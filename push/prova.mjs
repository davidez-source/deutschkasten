/* Prove del server delle notifiche, senza rete e senza chiavi vere.   Uso:  node push/prova.mjs   (Node 22.5 o più recente)
   Il servizio push è finto: apre i messaggi come farebbe il telefono e controlla la firma. */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { sendDue, nextAt, encrypt, b64, unb64 } from "./worker.js";

const S = crypto.subtle, P = { name: "ECDH", namedCurve: "P-256" }, txt = (s) => new TextEncoder().encode(s);
const ok = (name) => console.log("  ok  " + name);
console.error = () => {};            // gli errori provocati apposta non servono a schermo

/* --- esempio ufficiale dell'RFC 8291 --- */
{
  const pub = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", raw = unb64(pub);
  const jwk = { kty: "EC", crv: "P-256", x: b64(raw.slice(1, 33)), y: b64(raw.slice(33)) };
  const pair = {
    publicKey: await S.importKey("raw", raw, P, true, []),
    privateKey: await S.importKey("jwk", { ...jwk, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" }, P, false, ["deriveBits"])
  };
  const out = await encrypt("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg",
    txt("When I grow up, I want to be a watermelon"), { pair, salt: unb64("DGv6ra1nlYgDCS1FRnbzlw") });
  assert.equal(b64(out.slice(0, 86)), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
  assert.equal(b64(out.slice(86)), "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ");
  ok("cifratura uguale all'esempio dell'RFC 8291");
}

/* --- orari e ora legale --- */
{
  const at = (time, tz, now) => new Date(nextAt(time, tz, Date.parse(now))).toISOString();
  assert.equal(at("20:00", "Europe/Rome", "2026-12-27T12:00:00Z"), "2026-12-27T19:00:00.000Z");
  assert.equal(at("20:00", "Europe/Rome", "2026-12-27T19:00:00Z"), "2026-12-28T19:00:00.000Z");
  assert.equal(at("00:05", "Europe/Rome", "2026-12-27T23:30:00Z"), "2026-12-28T23:05:00.000Z");
  assert.equal(at("07:02", "Europe/Rome", "2027-03-27T07:00:00Z"), "2027-03-28T05:02:00.000Z");   // inizia l'ora legale
  assert.equal(at("07:02", "Europe/Rome", "2027-10-30T06:00:00Z"), "2027-10-31T06:02:00.000Z");   // finisce
  assert.equal(at("23:30", "America/Los_Angeles", "2026-12-28T07:00:00Z"), "2026-12-28T07:30:00.000Z");
  assert.equal(at("06:00", "Asia/Kolkata", "2026-12-27T20:00:00Z"), "2026-12-28T00:30:00.000Z");
  for (const [tz, from] of [["Europe/Rome", "2027-03-28T00:00:00Z"], ["Europe/Rome", "2027-10-30T23:00:00Z"]]) {   // ore che non esistono o che tornano due volte
    const a = nextAt("02:30", tz, Date.parse(from)); assert.ok(a > Date.parse(from) && a - Date.parse(from) < 864e5);
  }
  ok("orari giusti in più fusi e con l'ora legale");
}

/* --- server intero, con database in memoria --- */
const sql = new DatabaseSync(":memory:");
const DB = {
  prepare(q) {
    const make = (args) => ({
      bind: (...a) => make(a),
      first: async () => { const r = sql.prepare(q).get(...args); return r ? { ...r } : null; },
      all: async () => ({ results: sql.prepare(q).all(...args).map((r) => ({ ...r })) }),
      run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...args).changes) } })
    });
    return make([]);
  },
  batch: async (list) => { for (const s of list) await s.run(); }
};
const keys = await S.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const env = { DB, NEW_WAIT: 5, ORIGINS: "https://app.test", VAPID_PUBLIC_KEY: b64(await S.exportKey("raw", keys.publicKey)), VAPID_PRIVATE_KEY: (await S.exportKey("jwk", keys.privateKey)).d };

async function phone(name) {
  const pair = await S.generateKey(P, true, ["deriveBits"]), auth = crypto.getRandomValues(new Uint8Array(16)), pub = new Uint8Array(await S.exportKey("raw", pair.publicKey));
  const endpoint = "https://fcm.googleapis.com/fcm/send/" + name;
  const read = async (body) => {
    const salt = body.slice(0, 16), from = body.slice(21, 86), derive = async (s, k, info, n) => new Uint8Array(await S.deriveBits({ name: "HKDF", hash: "SHA-256", salt: s, info }, await S.importKey("raw", k, "HKDF", false, ["deriveBits"]), n * 8));
    const shared = new Uint8Array(await S.deriveBits({ name: "ECDH", public: await S.importKey("raw", from, P, false, []) }, pair.privateKey, 256));
    const secret = await derive(auth, shared, Buffer.concat([txt("WebPush: info\0"), pub, from]), 32);
    const key = await S.importKey("raw", await derive(salt, secret, txt("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["decrypt"]);
    const plain = new Uint8Array(await S.decrypt({ name: "AES-GCM", iv: await derive(salt, secret, txt("Content-Encoding: nonce\0"), 12) }, key, body.slice(86)));
    assert.equal(plain.at(-1), 2);
    return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)));
  };
  return { endpoint, read, subscription: { endpoint, keys: { p256dh: b64(pub), auth: b64(auth) } } };
}
const phones = {}, sent = [];
let answer = () => 201;
globalThis.fetch = async (url, o) => {
  const status = answer(url);
  if (status === 0) throw new Error("rete");
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(o.headers.Authorization), claims = JSON.parse(new TextDecoder().decode(unb64(m[2])));
  assert.ok(await S.verify({ name: "ECDSA", hash: "SHA-256" }, keys.publicKey, unb64(m[3]), txt(m[1] + "." + m[2])));
  assert.equal(claims.aud, new URL(url).origin); assert.equal(m[4], env.VAPID_PUBLIC_KEY);
  assert.ok(claims.exp - Date.now() / 1000 < 86400);
  sent.push({ url, msg: await phones[url].read(new Uint8Array(o.body)) });
  return new Response(null, { status });
};
const post = async (path, body, origin = "https://app.test") => {
  const r = await worker.fetch(new Request("https://server.test" + path, { method: "POST", headers: { Origin: origin }, body: typeof body === "string" ? body : JSON.stringify(body) }), env);
  return { status: r.status, ...(await r.json()) };
};
const row = (p) => ({ ...sql.prepare("SELECT * FROM devices WHERE endpoint = ?").get(p.endpoint) });
const took = () => sent.splice(0).map((x) => x.msg);
const a = await phone("a"), b = await phone("b");
phones[a.endpoint] = a; phones[b.endpoint] = b;

const rem = [{ id: "n_1", time: "07:02", kind: "default", text: "", on: true }, { id: "n_2", time: "20:00", kind: "custom", text: "Ripassa à è ü 🥨", on: true }, { id: "n_3", time: "21:00", kind: "default", text: "", on: false }];
assert.equal((await post("/sync", { subscription: a.subscription, tz: "Europe/Rome", reminders: rem })).status, 200);
const list = () => JSON.parse(row(a).reminders), at = (id) => list().find((r) => r.id === id).next;
assert.equal(list().length, 2); assert.equal(row(a).next_at, Math.min(at("n_1"), at("n_2")));
ok("il telefono si iscrive; i promemoria spenti non si salvano");

const first = at("n_1"), second = at("n_2");
await sendDue(env, Math.min(first, second) - 1); assert.deepEqual(took(), []);
await sendDue(env, first + 4000);
assert.deepEqual(took().filter((m) => m.id === "n_1"), [{ kind: "default", id: "n_1" }]);
await sendDue(env, first + 9000); assert.deepEqual(took().filter((m) => m.id === "n_1"), []);
assert.ok(at("n_1") > first);
sql.prepare("UPDATE devices SET reminders = ?, next_at = ?").run(JSON.stringify([{ id: "n_2", time: "20:00", text: rem[1].text, next: second }]), second);
await sendDue(env, second + 4000);
assert.deepEqual(took(), [{ kind: "custom", id: "n_2", text: rem[1].text }]);
ok("parte all'ora giusta, una volta sola, con il testo giusto");

// aprire l'app proprio all'ora del promemoria non deve farlo saltare
const now = Date.now(), due = now - 2000, hhmm = "07:02";
sql.prepare("UPDATE devices SET reminders = ?, next_at = ?").run(JSON.stringify([{ id: "n_1", time: hhmm, text: "", next: due }]), due);
await post("/sync", { subscription: a.subscription, tz: "Europe/Rome", reminders: [rem[0]] });
assert.equal(row(a).next_at, due);
await Promise.all([sendDue(env, now), sendDue(env, now), post("/sync", { subscription: a.subscription, tz: "Europe/Rome", reminders: [rem[0], rem[1]] })]);
await sendDue(env, now + 60000);
assert.equal(took().filter((m) => m.id === "n_1").length, 1);
ok("app aperta e timer nello stesso momento: una notifica, né zero né due");

const old = now - 2 * 3600e3;
sql.prepare("UPDATE devices SET reminders = ?, next_at = ?").run(JSON.stringify([{ id: "n_1", time: hhmm, text: "", next: old }]), old);
await sendDue(env, now); assert.deepEqual(took(), []); assert.ok(row(a).next_at > now);
ok("dopo un guasto lungo del server non arrivano promemoria vecchi");

assert.equal((await post("/test", { endpoint: a.endpoint })).status, 200); assert.deepEqual(took(), [{ kind: "test", id: "test" }]);
assert.equal((await post("/test", { endpoint: a.endpoint })).error, "wait");
assert.equal((await post("/test", { endpoint: b.endpoint })).error, "unknown");
ok("notifica di prova, con un limite contro i tocchi ripetuti");

await post("/sync", { subscription: b.subscription, tz: "Marte/Olimpo", reminders: rem }); assert.equal(row(b).tz, "Europe/Rome");
const dueAll = () => { const t = Date.now() - 1000; for (const p of [a, b]) sql.prepare("UPDATE devices SET reminders = ?, next_at = ? WHERE endpoint = ?").run(JSON.stringify([{ id: "n_1", time: hhmm, text: "", next: t }]), t, p.endpoint); };
let tries = 0;
dueAll(); answer = (u) => (u === a.endpoint && !tries++ ? 503 : 201);
await sendDue(env, Date.now()); assert.equal(took().length, 3); assert.equal(tries, 2);   // a: 503 e poi 201; b: 201
dueAll(); answer = (u) => (u === a.endpoint ? 0 : 201);
await sendDue(env, Date.now()); assert.equal(took().length, 1); assert.ok(row(a).endpoint);
// iscrizione appena fatta: il 410 può essere un falso allarme
tries = 0; sql.prepare("UPDATE devices SET test_at = 0").run(); answer = () => (tries++ < 3 ? 410 : 201);
assert.equal((await post("/test", { endpoint: a.endpoint })).status, 200); assert.equal(took().length, 4); assert.equal(tries, 4);
dueAll(); answer = (u) => (u === a.endpoint ? 410 : 201);
await sendDue(env, Date.now()); took(); assert.ok(row(a).endpoint);
sql.prepare("UPDATE devices SET born = ?").run(Date.now() - 864e5); dueAll();
await sendDue(env, Date.now()); took(); assert.equal(row(a).endpoint, undefined); assert.ok(row(b).endpoint);
answer = () => 201;
ok("servizio push guasto o telefono sparito: gli altri ricevono lo stesso");

assert.equal((await post("/unsubscribe", { endpoint: b.endpoint })).status, 200); assert.equal(row(b).endpoint, undefined);
ok("disattivare cancella il telefono dal server");

const bad = async (change, body = { subscription: a.subscription, tz: "Europe/Rome", reminders: rem }) => (await post("/sync", change(structuredClone(body)))).status;
for (const url of ["https://example.com/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.example.com/x", "https://fcm.googleapis.com:8443/x", "https://u@fcm.googleapis.com/x", "https://127.0.0.1/x", "x", null])
  assert.equal(await bad((x) => { x.subscription.endpoint = url; return x; }), 400);
for (const url of ["https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-am3p.notify.windows.com/w/?token=x"])
  assert.equal(await bad((x) => { x.subscription.endpoint = url; return x; }), 200);
assert.equal(await bad((x) => { x.subscription.keys.auth = "abc"; return x; }), 400);
assert.equal(await bad((x) => { delete x.subscription; return x; }), 400);
assert.equal(await bad((x) => { x.reminders[0].time = "25:00"; return x; }), 400);
assert.equal(await bad((x) => { x.reminders = Array(9).fill(x.reminders[0]); return x; }), 400);
assert.equal(await bad((x) => { x.reminders = [null]; return x; }), 400);
assert.equal((await post("/sync", "{")).status, 400); assert.equal((await post("/sync", "null")).status, 400);
assert.equal((await post("/sync", "x".repeat(9000))).status, 413);
assert.equal((await post("/sync", {}, "https://altro.test")).status, 403);
ok("richieste sbagliate, altri siti e indirizzi non push: rifiutati");
console.log("Tutto a posto.");
