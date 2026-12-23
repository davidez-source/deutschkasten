#!/usr/bin/env python3
"""Legge i feed RSS/Atom elencati in data/hoeren.json e data/lesen.json e scrive
data/hoeren-feed.json e data/lesen-feed.json: solo titoli, anteprime, date e link.

Gira da solo ogni poche ore con .github/workflows/feeds.yml. Serve perché molti feed
non si possono leggere direttamente dal browser (CORS). Nessuna dipendenza esterna.

Uso:  python3 tools/update_feeds.py
"""
import html
import json
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
ITUNES = "{http://www.itunes.com/dtds/podcast-1.0.dtd}"
MAX_EPISODES = 25
MAX_ARTICLES = 25
MAX_BYTES = 25 * 1024 * 1024


def fnv(text):
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return format(h, "08x")


def make_id(prefix, guid):
    """Stesso schema di WK.makeId in js/hoeren.js: i duplicati si riconoscono ovunque."""
    return prefix + ":" + fnv(guid) + fnv(guid[::-1])


def clean(s, limit=0):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = re.sub(r"\s+", " ", html.unescape(s)).strip()
    if limit and len(s) > limit:
        s = s[:limit].rsplit(" ", 1)[0].rstrip(" ,;:–-") + " …"
    return s


def https(url):
    url = (url or "").strip()
    if url.startswith("http://"):
        url = "https://" + url[7:]
    return url if url.startswith("https://") else ""


def seconds(raw):
    raw = (raw or "").strip()
    if not raw:
        return 0
    try:
        total = 0
        for part in raw.split(":"):
            total = total * 60 + int(float(part))
        return total
    except ValueError:
        return 0


def iso(raw):
    raw = (raw or "").strip()
    if not raw:
        return ""
    try:
        d = parsedate_to_datetime(raw)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return ""
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")


def fetch(url):
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; feed-reader)"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read(MAX_BYTES)
        except Exception as e:  # rete o server: riprovo, poi passo oltre
            last = e
            time.sleep(1 + attempt * 2)
    raise last


def local(tag):
    return tag.rsplit("}", 1)[-1]


def child(node, *names):
    for n in names:
        for e in node:
            if local(e.tag) == n and (e.text or "").strip():
                return e.text
    return ""


def items_of(root):
    return [e for e in root.iter() if local(e.tag) in ("item", "entry")]


def link_of(node):
    for e in node:
        if local(e.tag) == "link":
            if (e.text or "").strip():
                return https(e.text)
            if e.get("href") and e.get("rel", "alternate") == "alternate":
                return https(e.get("href"))
    return ""


def episodes(pod):
    out = []
    for it in items_of(ET.fromstring(fetch(pod["feed"]))):
        enc = next((e for e in it if local(e.tag) == "enclosure"), None)
        audio = https(enc.get("url")) if enc is not None else ""
        title = clean(child(it, "title"))
        if not title or not audio:
            continue
        guid = child(it, "guid").strip() or audio
        if re.match(r"(?i)^trailer\b", title):
            continue
        out.append({
            "id": make_id(pod["id"], guid),
            "title": title,
            "url": link_of(it) or pod.get("url", ""),
            "audio": audio,
            "dur": seconds(it.findtext(ITUNES + "duration")),
            "date": iso(child(it, "pubDate", "published", "updated")),
            "desc": clean(child(it, "description", "summary"), 260),
        })
    out.sort(key=lambda e: e["date"], reverse=True)
    return out[: 1 if pod.get("live") else MAX_EPISODES]


def articles(src):
    skip = re.compile(src["skip"], re.I) if src.get("skip") else None
    out, seen = [], set()
    for it in items_of(ET.fromstring(fetch(src["feed"]))):
        title = clean(child(it, "title"))
        url = link_of(it).split("?")[0]
        teaser = clean(child(it, "description", "summary"), 240)
        if not title or not url or url in seen:
            continue
        if skip and skip.search(title + " " + teaser):
            continue
        seen.add(url)
        if teaser.startswith(title):
            teaser = teaser[len(title):].lstrip(" –-:|")
        out.append({
            "id": make_id(src["id"], url),
            "title": title,
            "url": url,
            "teaser": teaser,
            "date": iso(child(it, "pubDate", "published", "updated", "date")),
        })
    out.sort(key=lambda a: a["date"], reverse=True)
    return out[:MAX_ARTICLES]


def collect(sources, reader, old):
    """Se un feed non risponde tengo gli ultimi dati buoni."""
    result, problems = {}, []

    def one(s):
        try:
            data = reader(s)
            if not data:
                raise ValueError("feed vuoto")
            return s["id"], data, None
        except Exception as e:
            return s["id"], old.get(s["id"], []), f'{s["id"]}: {e}'

    with ThreadPoolExecutor(6) as ex:
        for sid, data, err in ex.map(one, sources):
            result[sid] = data
            if err:
                problems.append(err)
    return result, problems


def load(name):
    try:
        return json.loads((DATA / name).read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def write_if_changed(name, feeds):
    if load(name).get("feeds") == feeds:
        print(f"{name}: nessuna novità")
        return
    payload = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "feeds": feeds}
    (DATA / name).write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")
    print(f"{name}: aggiornato ({sum(len(v) for v in feeds.values())} voci)")


def main():
    pods = [p for p in load("hoeren.json").get("podcasts", []) if p.get("feed")]
    srcs = [s for s in load("lesen.json").get("sources", []) if s.get("feed")]
    hf, p1 = collect(pods, episodes, load("hoeren-feed.json").get("feeds", {}))
    lf, p2 = collect(srcs, articles, load("lesen-feed.json").get("feeds", {}))
    write_if_changed("hoeren-feed.json", hf)
    write_if_changed("lesen-feed.json", lf)
    for p in p1 + p2:
        print("ATTENZIONE", p, file=sys.stderr)
    # un feed che salta non deve bloccare gli altri; se saltano tutti, qualcosa non va
    return 1 if len(p1 + p2) == len(pods + srcs) else 0


if __name__ == "__main__":
    sys.exit(main())
