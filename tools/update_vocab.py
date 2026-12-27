#!/usr/bin/env python3
"""Porta in vocab-data.json le parole nuove e le correzioni del Wortschatzkasten della classe.

Legge soltanto il file pubblico della classe: di là non cambia niente. Gira da solo con
.github/workflows/feeds.yml, insieme ai podcast e agli articoli. Nessuna dipendenza esterna.

Per ogni parola vale questa regola:
  - nuova o corretta dalla classe  -> arriva qui
  - tolta dalla classe             -> si toglie anche qui
  - corretta o aggiunta solo qui   -> resta com'è, finché la classe non tocca la stessa parola
Per saperlo, tools/vocab-klasse.json ricorda com'erano le parole della classe l'ultima volta.

Se il file della classe è rotto o ne manca una bella fetta, non cambia nulla e avvisa.

Uso:  python3 tools/update_vocab.py [file o indirizzo da leggere al posto di quello della classe]
"""
import hashlib
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOCAB = ROOT / "vocab-data.json"
SEEN = ROOT / "tools" / "vocab-klasse.json"
SOURCE = "https://raw.githubusercontent.com/federicomargherit9/wortschatzkasten/main/vocab-data.json"
MAX_BYTES = 8 * 1024 * 1024
MAX_REMOVED = 0.10
TYPES = {"sostantivo", "verbo", "aggettivo", "avverbio", "preposizione", "congiunzione", "espressione"}


def digest(item):
    text = json.dumps(item, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]


def good_text(value):
    return isinstance(value, str) and value.strip() != ""


def good_item(i):
    return (
        isinstance(i, dict)
        and isinstance(i.get("id"), str) and re.fullmatch(r"[A-Za-z0-9_-]{1,40}", i["id"])
        and good_text(i.get("german")) and good_text(i.get("italian"))
        and i.get("type") in TYPES
        and isinstance(i.get("topics", []), list) and all(good_text(t) for t in i.get("topics", []))
        and all(isinstance(v, str) for k, v in i.items() if k != "topics")
    )


def merge(local, remote, seen):
    """Restituisce (lessico, memoria, riepilogo). ValueError se il file della classe non convince."""
    if not isinstance(remote, dict) or not isinstance(remote.get("items"), list) or not isinstance(remote.get("topics"), list):
        raise ValueError("il file della classe non ha la forma attesa")
    if not all(good_text(t) for t in remote["topics"]):
        raise ValueError("argomenti non validi nel file della classe")
    bad = [i.get("id") if isinstance(i, dict) else i for i in remote["items"] if not good_item(i)]
    ids = [i["id"] for i in remote["items"] if isinstance(i, dict) and isinstance(i.get("id"), str)]
    if len(set(ids)) != len(ids):
        raise ValueError("codici ripetuti nel file della classe")
    known = seen["items"]
    gone = set(known) - set(ids)
    if len(gone) > max(5, len(known) * MAX_REMOVED):
        raise ValueError(f"mancano {len(gone)} parole su {len(known)}: sembra un errore")

    mine = {i["id"]: i for i in local["items"]}
    out, memory, new, changed = [], {}, [], []
    for item in remote["items"]:
        if not good_item(item):                      # una scheda sbagliata non blocca le altre
            key = item.get("id") if isinstance(item, dict) else None
            if isinstance(key, str) and key in mine:
                out.append(mine[key])
                if key in known:
                    memory[key] = known[key]
            continue
        key, mark = item["id"], digest(item)
        memory[key] = mark
        if key in known and known[key] == mark:      # la classe non l'ha toccata: vale la versione di qui
            if key in mine:
                out.append(mine[key])
            continue
        if key not in mine:
            new.append(key)
        elif mine[key] != item:
            changed.append(key)
        out.append(item)
    placed = {i["id"] for i in out}
    removed = [k for k in mine if k in gone]
    out += [i for i in local["items"] if i["id"] not in placed and i["id"] not in gone]

    topics = list(remote["topics"])
    topics += [t for t in local["topics"] if t not in topics and t not in seen["topics"]]
    used = {t for i in out for t in i.get("topics", [])}
    topics += sorted(t for t in used if t not in topics)
    report = {"new": new, "changed": changed, "removed": removed, "bad": bad}
    return {"topics": topics, "items": out}, {"topics": remote["topics"], "items": memory}, report


def read(source):
    if not source.startswith("https://"):
        return json.loads(Path(source).read_text("utf-8"))
    req = urllib.request.Request(source, headers={"User-Agent": "Mozilla/5.0 (vocab reader)"})
    with urllib.request.urlopen(req, timeout=30) as res:
        body = res.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError("il file della classe è troppo grande")
    return json.loads(body.decode("utf-8"))


def save(path, data, indent):
    text = json.dumps(data, ensure_ascii=False, indent=indent) + "\n"
    if not path.exists() or path.read_text("utf-8").strip() != text.strip():
        path.write_text(text, "utf-8")


def main():
    local = json.loads(VOCAB.read_text("utf-8"))
    try:
        remote = read(sys.argv[1] if len(sys.argv) > 1 else SOURCE)
        # la prima volta la memoria non c'è: le parole uguali contano come già viste
        seen = json.loads(SEEN.read_text("utf-8")) if SEEN.exists() else {"topics": [], "items": {}}
        vocab, memory, r = merge(local, remote, seen)
    except Exception as e:                           # rete, file rotto: le parole di qui restano
        print(f"::warning::Lessico della classe non aggiornato: {e}")
        return
    save(VOCAB, vocab, 2)
    save(SEEN, memory, 0)
    if r["bad"]:
        print(f"::warning::Schede della classe saltate perché incomplete: {r['bad'][:10]}")
    print(f"Lessico: {len(vocab['items'])} parole, {len(r['new'])} nuove, {len(r['changed'])} corrette, {len(r['removed'])} tolte")


if __name__ == "__main__":
    main()
