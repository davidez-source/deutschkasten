/* Server delle notifiche di Deutschkasten e della copia del Wortschatzkasten (Cloudflare Worker + database D1).
   Ogni telefono gli lascia il suo indirizzo push, il fuso orario e l'elenco dei promemoria; un timer
   guarda ogni minuto quali spedire. Istruzioni in push/GUIDA-NOTIFICHE.md.

   Collegamenti da impostare nel Worker:
     DB                 database D1 (obbligatorio); la tabella si crea da sola
     VAPID_PUBLIC_KEY   chiave pubblica, la stessa scritta in index.html delle due app
     VAPID_PRIVATE_KEY  chiave privata, da salvare come segreto (Secret)
     ORIGINS            siti ammessi, separati da virgola (facoltativo) */

const ORIGINS = "https://davidez-source.github.io";
const CONTACT = "https://davidez-source.github.io/deutschkasten/";   // i servizi push vogliono sapere chi spedisce
// Si spedisce solo a questi servizi: altrimenti chiunque potrebbe far chiamare al server un sito qualsiasi.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const MAX_BODY = 8000, MAX_REMINDERS = 8, MAX_TEXT = 140;
const MAX_DEVICES = 1000;
const KEEP_DAYS = 400;               // un telefono che non apre l'app da più di un anno si cancella
const PER_RUN = 25;                  // telefoni per giro: il piano gratuito ammette 50 richieste
const TOO_LATE = 60 * 60e3;          // se il server è rimasto fermo, un promemoria vecchio di un'ora si salta
// Per qualche secondo dopo l'iscrizione Google può rispondere «indirizzo scaduto» anche se è buono:
// finché il telefono è nuovo aspetto e riprovo, e non lo cancello.
const NEW = 10 * 60e3, NEW_WAIT = 3000, NEW_TRIES = 4;
const TTL = 3 * 3600;                // secondi: a telefono spento la notifica aspetta al massimo tre ore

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
      if (text.length > MAX_BODY) return reply(413, { error: "size" });
      b = JSON.parse(text);
    } catch (e) { return reply(400, { error: "json" }); }
    if (!b || typeof b !== "object") return reply(400, { error: "json" });

    try {
      await prepareDb(env.DB);
      const path = new URL(req.url).pathname;
      if (path === "/sync") return await sync(env.DB, b, reply);
      if (path === "/test") return await test(env, b, reply);
      if (path === "/unsubscribe") {
        await env.DB.prepare("DELETE FROM devices WHERE id = ?").bind(await sha256(String(b.endpoint))).run();
        return reply(200, { ok: true });
      }
      return reply(404, { error: "path" });
    } catch (e) {
      console.error(e);
      return reply(500, { error: "server" });
    }
  },

  // ogni minuto
  async scheduled(event, env) {
    await prepareDb(env.DB);
    await sendDue(env, Date.now());
  }
};

async function prepareDb(db) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, tz TEXT NOT NULL, reminders TEXT NOT NULL, next_at INTEGER, test_at INTEGER NOT NULL DEFAULT 0, born INTEGER NOT NULL, at INTEGER NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS devices_next ON devices (next_at)")
  ]);
  ready = true;
}

/* ---------------- iscrizione ---------------- */

async function sync(db, b, reply) {
  const s = b.subscription || {}, k = s.keys || {};
  if (!goodEndpoint(s.endpoint) || !isKey(k.p256dh, 65) || !isKey(k.auth, 16)) return reply(400, { error: "subscription" });
  if (!Array.isArray(b.reminders) || b.reminders.length > MAX_REMINDERS) return reply(400, { error: "reminders" });
  const wanted = [];
  for (const r of b.reminders) {
    if (!r || typeof r.id !== "string" || !/^[\w-]{1,40}$/.test(r.id) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) return reply(400, { error: "reminders" });
    if (r.on === false) continue;
    const text = r.kind === "custom" ? String(r.text || "").slice(0, MAX_TEXT) : "";
    wanted.push({ id: r.id, time: r.time, text });
  }
  const tz = goodZone(b.tz) ? b.tz : "Europe/Rome", id = await sha256(s.endpoint);

  // l'app rimanda l'elenco a ogni apertura; se intanto passa il timer, rileggo e riprovo
  for (let i = 0; i < 4; i++) {
    const now = Date.now();
    const old = await db.prepare("SELECT rev, tz, p256dh, auth, reminders, at FROM devices WHERE id = ?").bind(id).first();
    const before = old && old.tz === tz ? JSON.parse(old.reminders) : [];
    const list = wanted.map((r) => {
      // orario non cambiato: tengo l'appuntamento che c'è, così aprire l'app all'ora esatta non lo fa saltare
      const same = before.find((x) => x.id === r.id && x.time === r.time);
      return { ...r, next: same ? same.next : nextAt(r.time, tz, now) };
    });
    const json = JSON.stringify(list), next = soonest(list);
    if (!old) {
      await db.prepare("DELETE FROM devices WHERE at < ?").bind(now - KEEP_DAYS * 864e5).run();
      const n = await db.prepare("SELECT COUNT(*) AS n FROM devices").first();
      if (n.n >= MAX_DEVICES) return reply(507, { error: "full" });
      const ins = await db.prepare("INSERT INTO devices (id, rev, endpoint, p256dh, auth, tz, reminders, next_at, born, at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING")
        .bind(id, s.endpoint, k.p256dh, k.auth, tz, json, next, now, now).run();
      if (ins.meta.changes === 1) return reply(200, { ok: true });
      continue;
    }
    // niente di nuovo: scrivo solo una volta al giorno, per ricordare che l'app è in uso
    if (old.tz === tz && old.p256dh === k.p256dh && old.auth === k.auth && old.reminders === json && now - old.at < 864e5) return reply(200, { ok: true });
    const up = await db.prepare("UPDATE devices SET rev = rev + 1, p256dh = ?, auth = ?, tz = ?, reminders = ?, next_at = ?, at = ? WHERE id = ? AND rev = ?")
      .bind(k.p256dh, k.auth, tz, json, next, now, id, old.rev).run();
    if (up.meta.changes === 1) return reply(200, { ok: true });
  }
  return reply(409, { error: "busy" });
}

async function test(env, b, reply) {
  const id = await sha256(String(b.endpoint)), now = Date.now();
  const d = await env.DB.prepare("SELECT * FROM devices WHERE id = ?").bind(id).first();
  if (!d) return reply(404, { error: "unknown" });
  const slot = await env.DB.prepare("UPDATE devices SET test_at = ? WHERE id = ? AND test_at < ?").bind(now, id, now - 5000).run();
  if (slot.meta.changes !== 1) return reply(429, { error: "wait" });
  const status = await send(env, d, { kind: "test", id: "test" }, {});
  if (gone(status) && !isNew(d)) await env.DB.prepare("DELETE FROM devices WHERE id = ?").bind(id).run();
  return status >= 200 && status < 300 ? reply(200, { ok: true }) : reply(502, { error: "push" });
}

/* ---------------- spedizione ---------------- */

export async function sendDue(env, now) {
  const { results } = await env.DB.prepare("SELECT * FROM devices WHERE next_at <= ? ORDER BY next_at LIMIT ?").bind(now, PER_RUN).all();
  const tokens = {};
  await Promise.all(results.map(async (d) => {
    try {
      const list = JSON.parse(d.reminders), due = [];
      for (const r of list) {
        if (r.next > now) continue;
        if (now - r.next < TOO_LATE) due.push(r);
        r.next = nextAt(r.time, d.tz, now);
      }
      // prima segno la prossima volta, poi spedisco: così la stessa notifica non può partire due volte
      const mine = await env.DB.prepare("UPDATE devices SET rev = rev + 1, reminders = ?, next_at = ? WHERE id = ? AND rev = ?")
        .bind(JSON.stringify(list), soonest(list), d.id, d.rev).run();
      if (mine.meta.changes !== 1) return;     // l'app ha appena cambiato l'elenco: se ne occupa il prossimo giro
      for (const r of due) {
        const status = await send(env, d, r.text ? { kind: "custom", id: r.id, text: r.text } : { kind: "default", id: r.id }, tokens);
        if (gone(status) && !isNew(d)) { await env.DB.prepare("DELETE FROM devices WHERE id = ?").bind(d.id).run(); return; }
      }
    } catch (e) { console.error(e); }          // un telefono con problemi non ferma gli altri
  }));
}

// notifiche tolte o app disinstallata: l'indirizzo non vale più
function gone(status) { return status === 404 || status === 410; }
function isNew(d) { return Date.now() - d.born < NEW; }

async function send(env, d, message, tokens) {
  const aud = new URL(d.endpoint).origin;
  tokens[aud] = tokens[aud] || vapid(env, aud);
  const body = await encrypt(d.p256dh, d.auth, new TextEncoder().encode(JSON.stringify(message)));
  const headers = { "Authorization": `vapid t=${await tokens[aud]}, k=${env.VAPID_PUBLIC_KEY}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": String(TTL), "Urgency": "high" };
  const post = async () => {
    try {
      const r = await fetch(d.endpoint, { method: "POST", headers, body, redirect: "manual" });
      if (!r.ok) console.error("push", aud, r.status, (await r.text()).slice(0, 200));
      else if (r.body) await r.body.cancel();
      return r.status;
    } catch (e) { console.error("push", aud, String(e)); return 0; }
  };
  let status = await post();
  if (status === 0 || status >= 500) status = await post();       // un guasto passeggero: riprovo una volta
  for (let i = 0; i < NEW_TRIES && gone(status) && isNew(d); i++) {
    await new Promise((r) => setTimeout(r, env.NEW_WAIT || NEW_WAIT));
    status = await post();
  }
  return status;
}

/* ---------------- orari ---------------- */

function soonest(list) { return list.length ? Math.min(...list.map((r) => r.next)) : null; }

// prossima volta che nel fuso tz sono le hh:mm, anche a cavallo dell'ora legale
export function nextAt(time, tz, after) {
  const [h, m] = time.split(":").map(Number), day = new Date(after + shift(after, tz));
  for (let i = 0; ; i++) {
    const wall = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + i, h, m);
    const at = wall - shift(wall - shift(wall, tz), tz);
    if (at > after) return at;
  }
}
// di quanti millisecondi l'ora del posto è avanti rispetto a UTC
function shift(ts, tz) {
  const p = {};
  for (const x of clock(tz).formatToParts(ts)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ts / 1000) * 1000;
}
const clocks = {};
function clock(tz) {
  return clocks[tz] = clocks[tz] || new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
}
function goodZone(tz) {
  if (typeof tz !== "string" || !/^[A-Za-z0-9_+\-/]{1,50}$/.test(tz)) return false;
  try { clock(tz); return true; } catch (e) { return false; }
}

/* ---------------- cifratura (RFC 8291) e firma (RFC 8292) ---------------- */

const text = (s) => new TextEncoder().encode(s);
function join(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export function unb64(s) { return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)); }
export function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function isKey(s, size) {
  if (typeof s !== "string" || s.length > 100) return false;
  try { return unb64(s).length === size; } catch (e) { return false; }
}
function goodEndpoint(s) {
  if (typeof s !== "string" || s.length > 1000) return false;
  try { const u = new URL(s); return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.test(u.hostname); } catch (e) { return false; }
}
async function sha256(s) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", text(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function hkdf(salt, key, info, size) {
  const k = await crypto.subtle.importKey("raw", key, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, size * 8));
}
const P256 = { name: "ECDH", namedCurve: "P-256" };

// fixed serve solo alla prova, che confronta il risultato con l'esempio dell'RFC
export async function encrypt(p256dh, auth, message, fixed) {
  const phone = unb64(p256dh), pair = fixed ? fixed.pair : await crypto.subtle.generateKey(P256, true, ["deriveBits"]);
  const salt = fixed ? fixed.salt : crypto.getRandomValues(new Uint8Array(16));
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", phone, P256, false, []) }, pair.privateKey, 256));
  const secret = await hkdf(unb64(auth), shared, join(text("WebPush: info\0"), phone, mine), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, secret, text("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, secret, text("Content-Encoding: nonce\0"), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(message, new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, sealed);
}

async function vapid(env, aud) {
  const pub = unb64(env.VAPID_PUBLIC_KEY);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: b64(pub.slice(1, 33)), y: b64(pub.slice(33)), d: env.VAPID_PRIVATE_KEY }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o) => b64(text(JSON.stringify(o)));
  const head = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACT });
  return head + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(head)));
}
