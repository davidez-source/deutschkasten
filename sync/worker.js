/* Server di sincronizzazione fra Deutschkasten e Wortschatzkasten (Cloudflare Worker + database D1).
   Conserva un pacchetto cifrato per ogni codice personale: non sa di chi è e non può leggerlo,
   perché la chiave resta nelle app. Istruzioni in sync/GUIDA-SYNC.md.

   Collegamenti da impostare nel Worker:
     DB        database D1 (obbligatorio); la tabella si crea da sola
     ORIGINS   siti ammessi, separati da virgola (facoltativo) */

const ORIGINS = "https://davidez-source.github.io,https://federicomargherit9.github.io";
const MAX_DATA = 1000000;            // caratteri per pacchetto: di solito ne bastano 30.000
const MAX_ROOMS = 1000;              // codici in tutto
const KEEP_DAYS = 400;               // un codice mai usato per più di un anno si cancella

let ready = false;

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ORIGINS || ORIGINS).split(",").map((s) => s.trim()).includes(origin);
    const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "Vary": "Origin" };
    if (allowed) headers["Access-Control-Allow-Origin"] = origin;
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });

    if (req.method === "OPTIONS") {
      return new Response(null, { status: allowed ? 204 : 403, headers: { ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
    }
    if (!allowed) return reply(403, { error: "origin" });
    if (req.method !== "POST") return reply(405, { error: "method" });

    let b;
    try {
      const text = await req.text();
      if (text.length > MAX_DATA + 1000) return reply(413, { error: "size" });
      b = JSON.parse(text);
    } catch (e) { return reply(400, { error: "json" }); }
    if (!b || typeof b.id !== "string" || !/^[0-9a-f]{64}$/.test(b.id)) return reply(400, { error: "id" });

    try {
      if (!ready) {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)").run();
        ready = true;
      }
      const id = await sha256(b.id);           // chi leggesse il database non potrebbe usare i codici
      const path = new URL(req.url).pathname;
      if (path === "/v1/pull") return reply(200, await pull(env.DB, id, b.rev));
      if (path === "/v1/push") return await push(env.DB, id, b, reply);
      if (path === "/v1/drop") {
        await env.DB.prepare("DELETE FROM rooms WHERE id = ?").bind(id).run();
        return reply(200, { ok: true });
      }
      return reply(404, { error: "path" });
    } catch (e) {
      console.error(e);
      return reply(500, { error: "server" });
    }
  }
};

async function pull(db, id, rev) {
  const r = await db.prepare("SELECT rev FROM rooms WHERE id = ?").bind(id).first();
  if (!r) return { rev: 0 };
  if (r.rev === rev) return { rev, same: true };
  return await db.prepare("SELECT rev, data FROM rooms WHERE id = ?").bind(id).first() || { rev: 0 };
}

// scrive solo se nessun altro ha scritto nel frattempo: altrimenti l'app rilegge, unisce e riprova
async function push(db, id, b, reply) {
  if (typeof b.data !== "string" || !b.data || b.data.length > MAX_DATA) return reply(413, { error: "size" });
  if (!Number.isInteger(b.base) || b.base < 0) return reply(400, { error: "base" });
  const now = Date.now();
  if (b.base === 0) {
    await db.prepare("DELETE FROM rooms WHERE at < ?").bind(now - KEEP_DAYS * 864e5).run();
    const n = await db.prepare("SELECT COUNT(*) AS n FROM rooms").first();
    if (n.n >= MAX_ROOMS) return reply(507, { error: "full" });
    const ins = await db.prepare("INSERT INTO rooms (id, rev, data, at) VALUES (?, 1, ?, ?) ON CONFLICT (id) DO NOTHING").bind(id, b.data, now).run();
    return ins.meta.changes === 1 ? reply(200, { rev: 1 }) : reply(409, { error: "conflict" });
  }
  const up = await db.prepare("UPDATE rooms SET rev = rev + 1, data = ?, at = ? WHERE id = ? AND rev = ?").bind(b.data, now, id, b.base).run();
  return up.meta.changes === 1 ? reply(200, { rev: b.base + 1 }) : reply(409, { error: "conflict" });
}

async function sha256(text) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
