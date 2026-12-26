#!/usr/bin/env python3
"""Legge i feed RSS/Atom elencati in data/hoeren.json e data/lesen.json e scrive
data/hoeren-feed.json e data/lesen-feed.json: solo titoli, anteprime, date e link.

Gira da solo ogni poche ore con .github/workflows/feeds.yml. Serve perché molti feed
non si possono leggere direttamente dal browser (CORS). Nessuna dipendenza esterna.

Campi facoltativi di una fonte in hoeren.json o lesen.json:
  skip       espressione regolare: le voci che la contengono si saltano
  max        quante voci tenere al massimo
  links      (podcast) accetta anche puntate da guardare sul sito, senza file audio
  html       (articoli) il sito non ha un feed: leggo i titoli dalla pagina iniziale
  evergreen  (articoli) schede sempre valide: niente data, quindi mai segnate come novità
  only       (articoli) tiene solo gli indirizzi che contengono questo testo
  rewrite    (articoli) [vecchio, nuovo]: corregge l'inizio degli indirizzi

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


def parse(raw):
    """Alcuni feed contengono riferimenti a caratteri vietati in XML (es. &#11;): li tolgo."""
    def ok(m):
        n = int(m.group(1)[1:], 16) if m.group(1)[0] in b"xX" else int(m.group(1))
        return m.group(0) if n in (9, 10, 13) or 32 <= n < 0xD800 or 0xE000 <= n <= 0xFFFD or 0x10000 <= n <= 0x10FFFF else b""
    return ET.fromstring(re.sub(rb"&#([xX][0-9a-fA-F]+|[0-9]+);", ok, raw))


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


def skipper(src):
    return re.compile(src["skip"], re.I) if src.get("skip") else None


def episodes(pod, old):
    out, skip = [], skipper(pod)
    for it in items_of(parse(fetch(pod["feed"]))):
        enc = next((e for e in it if local(e.tag) == "enclosure" and not (pod.get("links") and (e.get("type") or "").startswith("video"))), None)
        audio = https(enc.get("url")) if enc is not None else ""
        title = clean(child(it, "title"))
        url = link_of(it) or pod.get("url", "")
        if not title or not (audio or (pod.get("links") and url)):
            continue
        guid = child(it, "guid").strip() or audio or url
        if re.match(r"(?i)^trailer\b", title) or (skip and skip.search(title)):
            continue
        out.append({
            "id": make_id(pod["id"], guid),
            "title": title,
            "url": url,
            "audio": audio,
            "dur": seconds(it.findtext(ITUNES + "duration")),
            "date": iso(child(it, "pubDate", "published", "updated")),
            "desc": clean(child(it, "description", "summary"), 260),
        })
    out.sort(key=lambda e: e["date"], reverse=True)
    return out[: 1 if pod.get("live") else pod.get("max", MAX_EPISODES)]


def from_page(src, old):
    """Titoli e anteprime dalla pagina iniziale. La data è quella del primo avvistamento."""
    page = fetch(src["feed"]).decode("utf-8", "replace")
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    before = {a["url"]: a for a in old}
    out = []
    for block in re.findall(r"(?s)<article\b.*?</article>", page):
        a = re.search(r'<a href="(https://[^"]+)" title="([^"]+)"', block)
        p = re.search(r'(?s)<p class="[^"]*description[^"]*">(.*?)</p>', block)
        if a:
            url = html.unescape(a.group(1))
            out.append((clean(a.group(2)), url, clean(p.group(1), 240) if p else "", before.get(url, {}).get("date") or now))
    if not out:
        raise ValueError("nessun articolo trovato: la pagina è cambiata?")
    seen = {x[1] for x in out}
    # ciò che non è più in prima pagina resta in elenco finché c'è posto
    return out + [(a["title"], a["url"], a["teaser"], a["date"]) for a in old if a["url"] not in seen]


def from_feed(src, old):
    for it in items_of(parse(fetch(src["feed"]))):
        yield (clean(child(it, "title")), link_of(it).split("?")[0], clean(child(it, "description", "summary"), 240),
               iso(child(it, "pubDate", "published", "updated", "date")))


def articles(src, old):
    skip = skipper(src)
    out, seen = [], set()
    for title, url, teaser, date in (from_page if src.get("html") else from_feed)(src, old):
        if src.get("rewrite") and url.startswith(src["rewrite"][0]):
            url = src["rewrite"][1] + url[len(src["rewrite"][0]):]
        if not title or not url or url in seen or (src.get("only") and src["only"] not in url):
            continue
        if skip and skip.search(title + " " + teaser):
            continue
        seen.add(url)
        if re.match(r"Der Beitrag .* erschien zuerst auf", teaser):
            teaser = ""
        if teaser.startswith(title):
            teaser = teaser[len(title):].lstrip(" –-:|")
        out.append({"id": make_id(src["id"], url), "title": title, "url": url, "teaser": teaser, "date": "" if src.get("evergreen") else date})
    if not src.get("evergreen"):
        out.sort(key=lambda a: a["date"], reverse=True)
    return out[: src.get("max", MAX_ARTICLES)]


def collect(sources, reader, old):
    """Se un feed non risponde tengo gli ultimi dati buoni."""
    result, problems = {}, []

    def one(s):
        try:
            data = reader(s, old.get(s["id"], []))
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
