/* Sincronizzazione delle parole fra Deutschkasten e Wortschatzkasten.
   Questo file è identico nelle due app: chi lo cambia in una lo copia nell'altra.

   Le app si scambiano, tramite un piccolo server (sync/worker.js), un pacchetto cifrato con: parole
   aggiunte, argomenti, segni, modifiche, ripassi e statistiche. Tema, notifiche e tutto il resto no.
   Il codice personale non lascia mai l'app: da lui si ricavano l'indirizzo del pacchetto e la chiave.

   Come si uniscono i dati: ogni app ricorda com'era il pacchetto l'ultima volta (base) e confronta
   quella copia con i dati di qui e con quelli del server. Ciò che è cambiato da una parte sola passa
   all'altra; se è cambiato da tutte e due, decide la regola scritta in merge(). */
(function (root) {
"use strict";

var PARTS = ["custom", "topics", "flags", "deleted", "overrides", "srs", "stats", "hist", "time"];
var EVERY = 20000, TIME_EVERY = 300000;   // ogni quanto guardo il server; ogni quanto mando il solo tempo di studio
var ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/* ---------------- unione ---------------- */

// testo uguale per oggetti uguali, anche se i campi sono in un altro ordine
function J(x) {
  if (x === undefined) return "";
  if (Array.isArray(x)) return "[" + x.map(J).join(",") + "]";
  if (x && typeof x === "object") return "{" + Object.keys(x).filter(function (k) { return x[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ":" + J(x[k]); }).join(",") + "}";
  return JSON.stringify(x);
}
function keysOf(a, b) { return Object.keys(Object.assign({}, a, b)); }

function mergeMap(b, l, r, clash, both) {
  var out = {};
  keysOf(r, l).forEach(function (k) {
    var jb = J(b[k]), jl = J(l[k]), jr = J(r[k]), v;
    if (jr === jb || (jl === jr && !both)) v = l[k];
    else if (jl === jb) v = r[k];
    else v = l[k] === undefined ? r[k] : r[k] === undefined ? l[k] : clash(l[k], r[k], b[k]);
    if (v !== undefined) out[k] = v;
  });
  return out;
}
// campo per campo: se lo stesso campo è cambiato da tutte e due le parti vale quello di qui
function mergeFields(l, r, b) { return mergeMap(b || {}, l, r, function (x) { return x; }); }
function mergeSet(b, l, r) {
  var on = function (a) { var o = {}; a.forEach(function (k) { o[k] = 1; }); return o; };
  return Object.keys(mergeMap(on(b), on(l), on(r), function () { return 1; }));
}
// i contatori si sommano: quanto c'è sul server più quanto si è fatto qui dall'ultima volta.
// Al primo collegamento non si sa cosa sia in comune, quindi vale il numero più alto.
function count(b, l, r) {
  l = l || 0; r = r || 0;
  return b === null ? Math.max(l, r) : Math.max(0, Math.round((r + l - (b || 0)) * 10) / 10);
}
function mergeDays(b, l, r) {
  var out = {};
  keysOf(r, l).sort().forEach(function (d) { var n = count(b && b[d], l[d], r[d]); if (n) out[d] = n; });
  return out;
}
// di una parola vale l'ultimo ripasso; nello stesso giorno, quello con più risposte
function mergeReview(l, r, b) {
  var tries = function (x) { return (x.right || 0) + (x.wrong || 0); };
  var a = l.last || "", c = r.last || "";
  var mine = a !== c ? a > c : tries(l) !== tries(r) ? tries(l) > tries(r) : (l.box || 0) >= (r.box || 0);
  var out = Object.assign({}, mine ? l : r);
  out.right = count(b && b.right, l.right, r.right);
  out.wrong = count(b && b.wrong, l.wrong, r.wrong);
  return out;
}
function dayBefore(d) {
  var p = d.split("-"), x = new Date(+p[0], +p[1] - 1, +p[2] - 1);
  return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
}
function mergeStreak(l, r) {
  var a = l.lastDay || "", b = r.lastDay || "";
  if (a === b) return { streak: Math.max(l.streak || 0, r.streak || 0), lastDay: a || null };
  var last = a > b ? l : r, prev = a > b ? r : l, n = last.streak || 0;
  // ieri un'app e oggi l'altra: i giorni di fila continuano
  if (prev.lastDay && dayBefore(last.lastDay) === prev.lastDay) n = Math.max(n, (prev.streak || 0) + 1);
  return { streak: n, lastDay: last.lastDay };
}
// base null = primo collegamento
function merge(base, l, r) {
  var b = base || { custom: {}, topics: [], flags: {}, deleted: [], overrides: {}, srs: {} };
  var bs = base ? base.stats : null, bh = base ? base.hist : null, bt = base ? base.time : null, days = {};
  keysOf(r.hist.days, l.hist.days).sort().forEach(function (d) {
    var x = l.hist.days[d] || {}, y = r.hist.days[d] || {}, z = bh ? bh.days[d] || {} : null, row = {}, any = false;
    ["n", "u", "k", "d", "l"].forEach(function (f) { row[f] = count(z && z[f], x[f], y[f]); any = any || row[f] > 0; });
    if (any) days[d] = row;
  });
  return {
    custom: mergeMap(b.custom, l.custom, r.custom, mergeFields),
    topics: mergeSet(b.topics, l.topics, r.topics),
    flags: mergeMap(b.flags, l.flags, r.flags, function (x) { return x; }),
    deleted: mergeSet(b.deleted, l.deleted, r.deleted),
    overrides: mergeMap(b.overrides, l.overrides, r.overrides, mergeFields),
    // la stessa parola ripassata di qua e di là: le risposte si sommano, anche se i numeri sembrano uguali
    srs: mergeMap(b.srs, l.srs, r.srs, function (x, y, z) { return mergeReview(x, y, base ? z || {} : null); }, true),
    stats: Object.assign(mergeStreak(l.stats, r.stats), { total: count(bs && bs.total, l.stats.total, r.stats.total), byDay: mergeDays(bs && bs.byDay, l.stats.byDay, r.stats.byDay) }),
    hist: { since: [l.hist.since, r.hist.since].filter(Boolean).sort()[0] || null, days: days },
    time: { total: count(bt && bt.total, l.time.total, r.time.total), byDay: mergeDays(bt && bt.byDay, l.time.byDay, r.time.byDay) }
  };
}

// dai dati dell'app al pacchetto e ritorno
function pack(s) {
  var custom = {}, flags = {}, st = s.stats || {}, h = s.hist || {}, t = s.time || {};
  (s.custom || []).forEach(function (i) { if (i && i.id) custom[i.id] = i; });
  Object.keys(s.flags || {}).forEach(function (k) { if (s.flags[k]) flags[k] = true; });
  return JSON.parse(JSON.stringify({
    custom: custom, topics: s.topics || [], flags: flags, deleted: s.deleted || [], overrides: s.overrides || {}, srs: s.srs || {},
    stats: { streak: st.streak || 0, lastDay: st.lastDay || null, total: st.total || 0, byDay: st.byDay || {} },
    hist: { since: h.since || null, days: h.days || {} }, time: { total: t.total || 0, byDay: t.byDay || {} }
  }));
}
function unpack(w) {
  var o = JSON.parse(JSON.stringify(w));
  o.custom = Object.keys(o.custom).map(function (k) { return o.custom[k]; });
  return o;
}
function sound(w) {
  var obj = function (x) { return !!x && typeof x === "object" && !Array.isArray(x); };
  return obj(w) && ["custom", "flags", "overrides", "srs", "stats", "hist", "time"].every(function (k) { return obj(w[k]); }) &&
    Array.isArray(w.topics) && Array.isArray(w.deleted) && obj(w.stats.byDay) && obj(w.hist.days) && obj(w.time.byDay);
}

/* ---------------- codice e cifratura ---------------- */

function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(20)), function (n) { return ALPHABET[n & 31]; }).join("");
}
function cleanCode(t) {
  t = String(t || "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
  return /^[0-9A-HJKMNP-TV-Z]{20}$/.test(t) ? t : "";
}
function showCode(c) { return c.replace(/(.{4})(?=.)/g, "$1-"); }
function secrets(code) {
  var enc = new TextEncoder();
  var how = function (info) { return { name: "HKDF", hash: "SHA-256", salt: enc.encode("wortschatz-sync-1"), info: enc.encode(info) }; };
  return crypto.subtle.importKey("raw", enc.encode(code), "HKDF", false, ["deriveBits", "deriveKey"]).then(function (k) {
    return Promise.all([crypto.subtle.deriveBits(how("id"), k, 256), crypto.subtle.deriveKey(how("key"), k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])]);
  }).then(function (x) {
    return { id: Array.from(new Uint8Array(x[0]), function (n) { return n.toString(16).padStart(2, "0"); }).join(""), key: x[1] };
  });
}
function through(bytes, stream) { return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
// un byte (1 = compresso), 12 byte casuali, testo cifrato
function seal(key, obj) {
  var raw = new TextEncoder().encode(JSON.stringify(obj)), zip = typeof CompressionStream === "function", iv = crypto.getRandomValues(new Uint8Array(12));
  return (zip ? through(raw, new CompressionStream("gzip")) : Promise.resolve(raw)).then(function (b) { return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, b); }).then(function (c) {
    var c8 = new Uint8Array(c), s = String.fromCharCode(zip ? 1 : 0);
    iv.forEach(function (n) { s += String.fromCharCode(n); });
    for (var i = 0; i < c8.length; i += 8192) s += String.fromCharCode.apply(null, c8.subarray(i, i + 8192));
    return btoa(s);
  });
}
function open(key, text) {
  var all = Uint8Array.from(atob(text), function (c) { return c.charCodeAt(0); });
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(1, 13) }, key, all.subarray(13)).then(function (b) {
    b = new Uint8Array(b);
    if (!all[0]) return b;
    if (typeof DecompressionStream !== "function") throw new Error("old");
    return through(b, new DecompressionStream("gzip"));
  }).then(function (b) { return JSON.parse(new TextDecoder().decode(b)); });
}

/* ---------------- testi ---------------- */

var TEXT = {
  title: ["Sincronizzazione", "Synchronisierung"],
  off: ["spenta", "aus"], on: ["attiva", "aktiv"],
  what: ["Tiene uguali parole aggiunte, segni, ripassi e statistiche fra Deutschkasten e Wortschatzkasten, anche su dispositivi diversi.", "Hält eigene Wörter, Markierungen, Wiederholungen und Statistik in Deutschkasten und Wortschatzkasten gleich, auch auf verschiedenen Geräten."],
  first: ["Prima app", "Erste App"], first_p: ["Crea il codice qui, poi scrivilo nell’altra app.", "Erstelle hier den Code und gib ihn dann in der anderen App ein."],
  make: ["Crea un codice", "Code erstellen"],
  second: ["Hai già un codice?", "Hast du schon einen Code?"], ph: ["XXXX-XXXX-XXXX-XXXX-XXXX", "XXXX-XXXX-XXXX-XXXX-XXXX"], join: ["Collega", "Verbinden"],
  yours: ["Il tuo codice", "Dein Code"], yours_p: ["Scrivilo nell’altra app: Impostazioni → Sincronizzazione. Tienilo per te: chi lo ha può leggere e cambiare i tuoi progressi.", "Gib ihn in der anderen App ein: Einstellungen → Synchronisierung. Gib ihn nicht weiter: Wer ihn hat, kann deinen Fortschritt lesen und ändern."],
  copy: ["Copia il codice", "Code kopieren"], copied: ["Codice copiato.", "Code kopiert."], nocopy: ["Non riesco a copiarlo: tieni premuto sul codice.", "Kopieren klappt nicht: Halte den Code gedrückt."],
  now: ["Sincronizza ora", "Jetzt synchronisieren"],
  leave: ["Scollega quest’app", "Diese App trennen"], leave_p: ["i dati di qui restano", "die Daten hier bleiben"],
  drop: ["Chiudi e cancella dal server", "Beenden und vom Server löschen"], drop_p: ["si scollegano tutte le app, i dati restano in ognuna", "alle Apps werden getrennt, ihre Daten bleiben"],
  drop2: ["Sicuro? Tocca ancora per cancellare", "Sicher? Zum Löschen noch einmal tippen"],
  safe: ["Prima di unire i dati salvo una copia: puoi tornare indietro da Impostazioni → Backup.", "Vor dem Zusammenführen wird eine Kopie gespeichert: Zurück geht es über Einstellungen → Backup."],
  s_ok: ["Tutto aggiornato · {t}", "Alles aktuell · {t}"], s_run: ["Sto aggiornando…", "Wird aktualisiert…"],
  s_net: ["Nessuna connessione: riprovo da solo.", "Keine Verbindung: Es wird automatisch erneut versucht."],
  s_err: ["Il server non risponde: riprovo da solo.", "Der Server antwortet nicht: Es wird automatisch erneut versucht."],
  s_old: ["Questo dispositivo è troppo vecchio per leggere i dati.", "Dieses Gerät ist zu alt, um die Daten zu lesen."],
  s_bad: ["I dati sul server non sono leggibili.", "Die Daten auf dem Server sind nicht lesbar."],
  s_full: ["La memoria del browser è piena: sincronizzazione spenta.", "Der Browserspeicher ist voll: Synchronisierung beendet."],
  wrong: ["Il codice non è completo: sono 20 lettere e numeri.", "Der Code ist nicht vollständig: Es sind 20 Buchstaben und Zahlen."],
  missing: ["Nessuna app usa questo codice. Controlla di averlo scritto bene.", "Keine App benutzt diesen Code. Prüfe die Eingabe."],
  linked: ["App collegate.", "Apps verbunden."], made: ["Codice creato.", "Code erstellt."], left: ["App scollegata.", "App getrennt."],
  gone: ["La sincronizzazione è stata chiusa. I tuoi dati restano qui.", "Die Synchronisierung wurde beendet. Deine Daten bleiben hier."]
};

/* ---------------- motore ---------------- */

/* api: url, name (nome in memoria), lang(), store, read(parte), write(parte), refresh(), backup(),
        actions, openSheet(html, keep), closeSheet(), sheet(), toast(testo), esc(testo) */
function start(api) {
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // sul computer si prova con sync/prova-locale.mjs, mai con i dati veri
  var url = (local ? "http://" + location.hostname + ":8790" : api.url || "").replace(/\/+$/, "");
  var usable = !!url && !!(root.crypto && crypto.subtle);
  var status = "", running = null, again = false, timer = null, dirty = false, applying = false, lastRun = 0, okAt = 0, dropAsk = false;

  function T(k, o) { var s = TEXT[k][api.lang() === "de" ? 1 : 0]; return o ? s.replace("{t}", o.t) : s; }
  function cfg() { try { return JSON.parse(localStorage.getItem(api.name)) || {}; } catch (e) { return {}; } }
  function setCfg(c) { try { localStorage.setItem(api.name, JSON.stringify(c)); return true; } catch (e) { return false; } }

  // la memoria del browser è la versione buona: un'altra scheda può averla cambiata
  function reread() { PARTS.forEach(function (p) { var v = api.read(p); if (v) api.store[p] = v; }); }
  function mine() { var o = {}; PARTS.forEach(function (p) { o[p] = api.read(p); }); return pack(o); }
  // se i ripassi spariscono tutti insieme è un guasto, non una scelta: li rimetto invece di cancellarli anche di là
  function repair(w, base) {
    if (base && Object.keys(base.srs).length > 20 && !Object.keys(w.srs).length) return Object.assign({}, w, { srs: base.srs, custom: Object.keys(w.custom).length ? w.custom : base.custom });
    return w;
  }
  function apply(w) {
    var o = unpack(w);
    applying = true;
    try { PARTS.forEach(function (p) { api.store[p] = o[p]; api.write(p); }); } finally { applying = false; }
    api.refresh();
  }
  function call(path, body) {
    return fetch(url + "/v1/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined }).then(
      function (r) { if (r.ok || r.status === 409) return r.json(); throw new Error("server"); },
      function () { throw new Error("net"); });
  }

  function full() { forget(); api.toast(T("s_full")); throw new Error("full"); }

  // un giro completo: leggo, unisco, scrivo; se nel frattempo ha scritto l'altra app, ricomincio
  function round(s, code, left) {
    var c = cfg();
    if (c.code !== code) return Promise.resolve();
    return call("pull", { id: s.id, rev: c.rev || 0 }).then(function (res) {
      if (!res.rev && c.rev) { forget(); api.toast(T("gone")); return null; }
      if (!res.rev || res.same) return { rev: res.rev, words: res.rev ? c.base : null, pids: c.pids || [] };
      return open(s.key, res.data).then(function (p) {
        if (!p || !sound(p.words)) throw new Error("bad");
        return { rev: res.rev, words: p.words, pids: p.pids || [] };
      }, function (e) { throw new Error(e.message === "old" ? "old" : "bad"); });
    }).then(function (far) {
      if (!far) return;
      c = cfg();
      if (c.code !== code) return;
      // il mio ultimo invio era arrivato anche se la risposta si è persa: riparto da quello
      var base = c.pending && far.pids.indexOf(c.pending.pid) !== -1 ? c.pending.words : c.base || null;
      var here = mine(), good = repair(here, base), all = far.words ? merge(base, good, far.words) : good;
      if (J(all) !== J(here)) {
        apply(all);
        // memoria piena: una parte dei dati non si è salvata e sembrerebbe cancellata, quindi mi scollego
        if (J(Object.assign(mine(), { time: 0 })) !== J(Object.assign({}, all, { time: 0 }))) full();
      }
      var same = function (skip) { var f = function (w) { return J(Object.assign({}, w, skip)); }; return !!far.words && f(all) === f(far.words); };
      if (same() || (same({ time: 0 }) && Date.now() - (c.at || 0) < TIME_EVERY)) {
        if (c.rev === far.rev && !c.pending) return;       // niente di nuovo né qui né là
        if (!setCfg({ code: code, rev: far.rev, base: far.words, pids: far.pids, at: Date.now() })) full();
        return;
      }
      var pid = newCode().slice(0, 10), pids = far.pids.concat(pid).slice(-40);
      if (!setCfg({ code: code, rev: far.rev, base: far.words, pids: far.pids, pending: { pid: pid, words: all }, at: c.at })) full();
      return seal(s.key, { v: 1, pids: pids, words: all }).then(function (data) { return call("push", { id: s.id, base: far.rev, data: data }); }).then(function (r) {
        if (cfg().code !== code) return;
        if (r.error) { if (left > 0) return round(s, code, left - 1); throw new Error("server"); }
        if (!setCfg({ code: code, rev: r.rev, base: all, pids: pids, at: Date.now() })) full();
      });
    });
  }
  function run() {
    var code = cfg().code;
    if (!usable || !code) return Promise.resolve(false);
    if (running) { again = true; return running; }
    clearTimeout(timer); timer = null; dirty = false; lastRun = Date.now();
    if (status !== "ok") say("run");
    var job = function () { return secrets(code).then(function (s) { return round(s, code, 5); }); };
    // due schede della stessa app non sincronizzano insieme
    running = (navigator.locks ? navigator.locks.request(api.name, job) : job()).then(function () { okAt = Date.now(); say(cfg().code ? "ok" : ""); return true; }, function (e) {
      say({ net: "net", old: "old", bad: "bad", full: "" }[e.message] === undefined ? "err" : e.message === "full" ? "" : e.message);
      if (!{ net: 1, server: 1, bad: 1, old: 1, full: 1 }[e.message]) console.error(e);
      return false;
    }).then(function (ok) { running = null; if (again) { again = false; return run(); } return ok; });
    return running;
  }
  function soon(ms) { clearTimeout(timer); timer = setTimeout(run, ms); }
  function changed(part) {
    if (applying || !usable || PARTS.indexOf(part) === -1 || !cfg().code) return;
    if (part === "time") return;            // il tempo cambia di continuo: parte insieme al resto
    dirty = true; soon(2500);
  }
  function forget() { clearTimeout(timer); try { localStorage.removeItem(api.name); } catch (e) {} status = ""; paint(); }

  if (usable) {
    document.addEventListener("visibilitychange", function () {
      if (!cfg().code) return;
      if (document.visibilityState === "visible") { reread(); if (Date.now() - lastRun > 3000) run(); }
      else if (dirty) run();
    });
    root.addEventListener("online", function () { run(); });
    // un'altra scheda della stessa app ha salvato qualcosa
    root.addEventListener("storage", function (e) { if (e.key === api.name) { reread(); api.refresh(); paint(); } });
    setInterval(function () { if (document.visibilityState === "visible") run(); }, EVERY);
    if (cfg().code) soon(300);
  }

  /* ---------------- finestra ---------------- */

  function say(s) { status = s; var e = document.getElementById("syState"); if (e) e.textContent = stateText(); }
  function stateText() {
    var c = cfg();
    if (status && status !== "ok") return T("s_" + status);
    var at = okAt || c.at;
    return at ? T("s_ok", { t: new Date(at).toLocaleTimeString(api.lang() === "de" ? "de-DE" : "it-IT", { hour: "2-digit", minute: "2-digit" }) }) : T("s_run");
  }
  function isOpen() { var s = api.sheet(); return !!(s && s.querySelector("#syMark")); }
  function paint() { if (isOpen()) show(true); }
  function row(act, title, small, cls) { return '<button class="rowlink ' + (cls || "") + '" data-act="' + act + '"><span>' + title + "</span><small>" + small + "</small></button>"; }
  function show(keep) {
    var code = cfg().code, h = '<span id="syMark" class="sr"></span><div class="sheet-h"><h2>' + T("title") + '</h2><button class="iconbtn" data-act="closesheet" aria-label="✕">✕</button></div>';
    if (!code) {
      h += '<p class="setnote" style="margin:0 0 14px;font-size:14px">' + T("what") + "</p>" +
        '<div class="field"><label>' + T("first") + '</label><p class="setnote" style="margin:0 0 8px">' + T("first_p") + '</p><button class="btn block" data-act="symake">' + T("make") + "</button></div>" +
        '<div class="field"><label for="syCode">' + T("second") + '</label><input id="syCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' + T("ph") + '" />' +
        '<button class="btn ghost block" style="margin-top:8px" data-act="syjoin">' + T("join") + "</button></div>" +
        '<p class="setnote">' + T("safe") + "</p>";
    } else {
      h += '<p id="syState" role="status" style="margin:0 0 14px;font-size:14px;color:var(--ink-2)">' + stateText() + "</p>" +
        '<div class="field"><label>' + T("yours") + '</label><p id="syShow" style="margin:0 0 8px;font:600 17px/1.5 ui-monospace,Menlo,monospace;letter-spacing:.02em;user-select:all;-webkit-user-select:all;overflow-wrap:anywhere">' + showCode(code) + "</p>" +
        '<p class="setnote" style="margin:0 0 10px">' + T("yours_p") + '</p><button class="btn block" data-act="sycopy">' + T("copy") + "</button></div>" +
        '<button class="btn ghost block" style="margin-bottom:12px" data-act="synow">' + T("now") + "</button>" +
        row("syleave", T("leave"), T("leave_p")) + row("sydrop", T(dropAsk ? "drop2" : "drop"), T("drop_p"), "danger");
    }
    api.openSheet(h, !!keep);
  }
  function connect(code, fresh) {
    return Promise.resolve(api.backup()).catch(function () {}).then(function () {
      if (!setCfg({ code: code })) { api.toast(T("s_full")); return; }
      status = "run"; if (isOpen()) show(true);
      return run().then(function (ok) { if (ok && cfg().code) api.toast(T(fresh ? "made" : "linked")); paint(); });
    });
  }

  Object.assign(api.actions, {
    syopen: function () { dropAsk = false; show(false); },
    symake: function () { connect(newCode(), true); },
    syjoin: function () {
      var code = cleanCode((document.getElementById("syCode") || {}).value);
      if (!code) { api.toast(T("wrong")); return; }
      // controllo che esista prima di toccare i dati: un errore di battitura non deve creare un altro spazio
      secrets(code).then(function (s) { return call("pull", { id: s.id, rev: 0 }); }).then(function (r) {
        if (!r.rev) { api.toast(T("missing")); return; }
        return connect(code, false);
      }).catch(function (e) { api.toast(T(e.message === "net" ? "s_net" : "s_err")); });
    },
    sycopy: function () {
      var no = function () { api.toast(T("nocopy")); };
      try { navigator.clipboard.writeText(showCode(cfg().code)).then(function () { api.toast(T("copied")); }, no); } catch (e) { no(); }
    },
    synow: function () { run(); },
    syleave: function () { forget(); api.toast(T("left")); },
    sydrop: function () {
      if (!dropAsk) { dropAsk = true; show(true); return; }
      dropAsk = false;
      secrets(cfg().code).then(function (s) { return call("drop", { id: s.id }); }).then(function () { forget(); api.toast(T("gone")); }, function (e) { show(true); api.toast(T(e.message === "net" ? "s_net" : "s_err")); });
    }
  });

  return {
    changed: changed, run: run, leave: function () { if (cfg().code) forget(); },
    // riga per le impostazioni; vuota finché non c'è un server
    row: function () { return usable ? row("syopen", T("title"), cfg().code ? T("on") : T("off")) : ""; }
  };
}

root.WKSync = { start: start, merge: merge, pack: pack, unpack: unpack, cleanCode: cleanCode, showCode: showCode, newCode: newCode, secrets: secrets, seal: seal, open: open, J: J };
})(typeof window === "undefined" ? globalThis : window);
