/* =================================================================
   Hören — podcast: catalogo, ascolto, quiz, parole.

   Da dove arrivano gli episodi:
   · data/hoeren.json       raccolta comune, scelta a mano
   · data/hoeren-feed.json  ultimi episodi dei feed (lo scrive la GitHub Action)
   · dk_hoeren              cose personali: podcast ed episodi aggiunti, modifiche, ascolti, quiz
   Qui ci sono solo dati e link: l'audio resta sempre dall'editore.
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store, el = WK.el, A = WK.ACTIONS, F = WK.filter;
var LEVELS = ["A2", "B1", "B2", "C1"], HEARD_AT = 90, RESUME_BACK = 15, STREAK_SEC = 300;

/* ---------------- dati personali ---------------- */
var SHAPE = { fav: {}, heard: {}, pos: {}, cov: {}, quiz: {}, qs: {}, tx: {}, ov: {}, hid: {}, imp: {}, items: {}, podset: {}, snap: {}, time: {} };
WK.normalize.hoeren = function () {
  var h = store.hoeren = store.hoeren && typeof store.hoeren === "object" ? store.hoeren : {};
  Object.keys(SHAPE).forEach(function (k) { if (!h[k] || typeof h[k] !== "object") h[k] = {}; });
  ["own", "pods", "cats"].forEach(function (k) { if (!Array.isArray(h[k])) h[k] = []; });
  if (!h.time.byDay) h.time = { total: h.time.total || 0, byDay: {} };
  if (!h.seen) h.seen = WK.addDays(WK.today(), -3);        // al primo avvio "nuovo" = ultimi tre giorni
  dirty();
};
WK.merge.hoeren = function (a, b) {
  var out = Object.assign({}, b, a);
  ["fav", "heard", "qs", "tx", "ov", "hid", "imp", "items", "podset", "snap"].forEach(function (k) { out[k] = Object.assign({}, b[k], a[k]); });
  out.pos = Object.assign({}, b.pos, a.pos);
  Object.keys(b.pos || {}).forEach(function (id) { if (a.pos && a.pos[id] && (b.pos[id].at || 0) > (a.pos[id].at || 0)) out.pos[id] = b.pos[id]; });
  out.cov = Object.assign({}, b.cov, a.cov);
  Object.keys(b.cov || {}).forEach(function (id) {
    if (a.cov && a.cov[id]) out.cov[id] = { d: a.cov[id].d || b.cov[id].d, r: b.cov[id].r.reduce(addRange, a.cov[id].r.slice()) };
  });
  out.quiz = Object.assign({}, a.quiz);
  Object.keys(b.quiz || {}).forEach(function (id) {
    var mine = (out.quiz[id] || []).slice();
    b.quiz[id].forEach(function (x) { if (!mine.some(function (y) { return y.at === x.at; })) mine.push(x); });
    out.quiz[id] = mine.sort(function (x, y) { return x.at - y.at; });
  });
  ["own", "pods", "cats"].forEach(function (k) {
    out[k] = (a[k] || []).slice();
    (b[k] || []).forEach(function (x) { if (!out[k].some(function (y) { return y.id === x.id; })) out[k].push(x); });
  });
  var ta = a.time || {}, tb = b.time || {};
  out.time = { total: Math.max(ta.total || 0, tb.total || 0), byDay: WK.mergeDayMax(ta.byDay || {}, tb.byDay || {}) };
  return out;
};
function H() { return store.hoeren; }
function save() { WK.save("hoeren"); }

// stesso schema di tools/update_feeds.py: un episodio ha sempre lo stesso id, da qualunque parte arrivi
function fnv(s) {
  var h = 0x811C9DC5, b = unescape(encodeURIComponent(s));
  for (var i = 0; i < b.length; i++) h = Math.imul(h ^ b.charCodeAt(i), 0x01000193) >>> 0;
  return ("0000000" + h.toString(16)).slice(-8);
}
function makeId(prefix, guid) { return prefix + ":" + fnv(guid) + fnv(Array.from(guid).reverse().join("")); }
WK.makeId = makeId;

function httpsUrl(u) {
  u = String(u || "").trim().replace(/^http:\/\//i, "https://");
  try { return new URL(u).protocol === "https:" ? u : ""; } catch (e) { return ""; }
}
WK.httpsUrl = httpsUrl;
function bare(u) { return String(u || "").split("?")[0].replace(/\/+$/, ""); }

/* ---------------- indice degli episodi ---------------- */
var ix = null;
function dirty() { ix = null; }
WK.normalize.hoeren();

function index() {
  if (ix) return ix;
  var h = H(), cat = WK.data.hoeren || {}, feeds = (WK.data["hoeren-feed"] || {}).feeds || {};
  ix = { cats: (cat.categories || []).concat(h.cats), pods: [], pod: {}, by: {}, list: [], news: [], live: [] };
  var audioSeen = {}, urlSeen = {}, inFeed = {};
  (cat.podcasts || []).concat(h.pods).forEach(function (p) {
    if (ix.pod[p.id]) return;
    var q = Object.assign({}, p, h.podset[p.id] || {});
    q.own = h.pods.indexOf(p) !== -1;
    ix.pod[p.id] = q; ix.pods.push(q);
    var seen = {};
    q.feedItems = ((h.items[p.id] || {}).list || []).concat(feeds[p.id] || []).filter(function (e) { return seen[e.id] ? false : (seen[e.id] = true); });
    q.feedItems.forEach(function (e) { inFeed[e.id] = e; });
  });
  function add(orig, src) {
    if (ix.by[orig.id]) return;
    var ov = h.ov[orig.id], p = ix.pod[orig.pod] || {};
    var e = Object.assign({ cats: p.cats || [], level: p.level || "B2" }, orig, ov || {});
    e.src = src; e.mod = !!ov; e.orig = orig;
    e.podTitle = p.title || e.podTitle || "";
    ix.by[e.id] = e;
    if (h.hid[e.id] || p.hidden) { e.hidden = true; return; }
    if (src === "live") { ix.live.push(e); return; }
    // lo stesso episodio inserito a mano e arrivato dal feed conta una volta sola
    var a = bare(e.audio), u = bare(e.url);
    if (src === "feed" && ((a && audioSeen[a]) || (u && urlSeen[u] && urlSeen[u] !== bare(p.url)))) return;
    if (a) audioSeen[a] = true;
    if (u) urlSeen[u] = u;
    (src === "feed" ? ix.news : ix.list).push(e);
  }
  // il feed aggiorna i dati originali; le modifiche personali (ov) stanno sopra e non si toccano mai
  function fresh(e) { var f = inFeed[e.id]; return f ? Object.assign({}, e, { audio: f.audio || e.audio, dur: f.dur || e.dur }) : e; }
  (cat.episodes || []).forEach(function (e) { add(fresh(e), "kasten"); });
  h.own.forEach(function (e) { add(e, "own"); });
  Object.keys(h.imp).forEach(function (id) { var s = h.imp[id], f = inFeed[id]; add(Object.assign({}, s, f || {}, { id: id, pod: s.pod }), "rss"); });
  ix.pods.forEach(function (p) {
    p.feedItems.forEach(function (e) { add(Object.assign({ pod: p.id }, e), p.live ? "live" : "feed"); });
  });
  // episodi ascoltati o salvati che non sono più in nessun elenco
  Object.keys(h.snap).forEach(function (id) { if (!ix.by[id]) { ix.by[id] = Object.assign({ cats: [], level: "B2", src: "snap", gone: true, orig: h.snap[id] }, h.snap[id], h.ov[id] || {}); } });
  ix.news.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return ix;
}
function get(id) { return index().by[id] || null; }
function inCatalog(e) { return ["kasten", "own", "rss"].indexOf(e.src) !== -1; }

function snapshot(e) {
  return { id: e.id, pod: e.pod, podTitle: e.podTitle, title: e.title, url: e.url, audio: e.audio, dur: e.dur, date: e.date, desc: e.desc || "", cats: e.cats, level: e.level };
}
// quando un episodio ti interessa davvero tengo i suoi dati: i feed cancellano quelli vecchi
function keep(id) {
  var e = get(id), h = H();
  if (e && !h.snap[id] && e.src !== "kasten" && e.src !== "own") h.snap[id] = snapshot(e);
}
function importEp(id) {
  var e = get(id), h = H();
  if (!e || (e.src !== "feed" && e.src !== "snap")) return false;
  h.imp[id] = Object.assign(snapshot(e), { at: Date.now() });
  save(); dirty();
  return true;
}
// podcast con "importa da solo": i nuovi episodi entrano subito nel catalogo
function autoImport() {
  var h = H(), n = 0;
  index().news.slice().forEach(function (e) {
    if (index().pod[e.pod] && index().pod[e.pod].auto) { h.imp[e.id] = Object.assign(snapshot(e), { at: Date.now() }); n++; }
  });
  if (n) { save(); dirty(); }
}

/* ---------------- feed RSS ---------------- */
function parseFeed(xml, podId) {
  var doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("xml");
  function kids(n, name) { return Array.prototype.filter.call(n.children, function (c) { return c.localName === name; }); }
  function text(n) { for (var i = 1; i < arguments.length; i++) { var k = kids(n, arguments[i])[0]; if (k && k.textContent.trim()) return k.textContent.trim(); } return ""; }
  function plain(s, max) {
    var d = new DOMParser().parseFromString(String(s).replace(/<[^>]+>/g, " "), "text/html").body.textContent.replace(/\s+/g, " ").trim();
    return max && d.length > max ? d.slice(0, max).replace(/\s\S*$/, "") + " …" : d;
  }
  function secs(s) { return s ? Math.round(s.split(":").reduce(function (a, x) { return a * 60 + (parseFloat(x) || 0); }, 0)) : 0; }
  var root = doc.getElementsByTagName("channel")[0] || doc.documentElement;
  var img = kids(root, "image").map(function (n) { return n.getAttribute("href") || text(n, "url"); }).filter(Boolean)[0];
  var nodes = Array.prototype.concat.apply([], ["item", "entry"].map(function (t) { return Array.prototype.slice.call(doc.getElementsByTagName(t)); }));
  var list = nodes.map(function (n) {
    var links = kids(n, "link"), enc = kids(n, "enclosure")[0] || links.filter(function (l) { return l.getAttribute("rel") === "enclosure"; })[0];
    var audio = enc ? httpsUrl(enc.getAttribute("url") || enc.getAttribute("href")) : "";
    var link = links.map(function (l) { return l.textContent.trim() || (l.getAttribute("rel") !== "enclosure" ? l.getAttribute("href") : ""); }).filter(Boolean)[0];
    var title = plain(text(n, "title")), guid = text(n, "guid", "id") || audio, when = new Date(text(n, "pubDate", "published", "updated"));
    if (!title || !audio || !guid) return null;
    return { id: makeId(podId, guid), title: title, url: httpsUrl(link), audio: audio, dur: secs(text(n, "duration")), date: isNaN(when) ? "" : when.toISOString().slice(0, 16) + "Z", desc: plain(text(n, "description", "summary"), 260) };
  }).filter(Boolean);
  list.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return { title: plain(text(root, "title")), url: httpsUrl(kids(root, "link").map(function (l) { return l.textContent.trim() || l.getAttribute("href"); }).filter(Boolean)[0]), cover: httpsUrl(img), desc: plain(text(root, "description", "subtitle"), 200), items: list };
}
function fetchFeed(url, podId) {
  return fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" })
    .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
    .then(function (x) { return parseFeed(x, podId); });
}
function readPod(p) {
  var h = H(), slot = h.items[p.id] = h.items[p.id] || { at: 0, list: [] };
  return fetchFeed(p.feed, p.id).then(function (f) { slot.at = Date.now(); slot.err = false; slot.list = f.items.slice(0, 30); return f; },
    function (e) { slot.err = true; slot.tried = Date.now(); throw e; });
}
var liveAt = 0;
// i podcast personali e l'edizione "di adesso" si leggono dal telefono, quando si apre Hören
function refreshFeeds(force) {
  var h = H(), jobs = [];
  if (!navigator.onLine) return Promise.resolve();
  h.pods.forEach(function (p) {
    var s = h.items[p.id] || {};
    if (p.feed && (force || Date.now() - Math.max(s.at || 0, s.tried || 0) > 6 * 3600e3)) jobs.push(readPod(p).catch(function () {}));
  });
  if (force || Date.now() - liveAt > 600e3) {
    liveAt = Date.now();
    index().pods.forEach(function (p) {
      if (p.live && p.cors) jobs.push(fetchFeed(p.feed, p.id).then(function (f) {
        var all = WK.data["hoeren-feed"];
        if (f.items[0] && all && all.feeds) all.feeds[p.id] = f.items.slice(0, 1);
      }).catch(function () {}));
    });
  }
  if (!jobs.length) return Promise.resolve();
  return Promise.all(jobs).then(function () { save(); dirty(); autoImport(); if (WK.state.tab === "hoeren" || WK.state.tab === "start") WK.softRender(); });
}

/* ---------------- misura dell'ascolto ---------------- */
// tengo gli intervalli davvero riprodotti: saltare avanti non conta come ascolto
function addRange(list, r) {
  var a = r[0], b = r[1], out = [];
  list.forEach(function (x) {
    if (x[1] + 2 < a || x[0] - 2 > b) out.push(x);
    else { a = Math.min(a, x[0]); b = Math.max(b, x[1]); }
  });
  out.push([Math.round(a), Math.round(b)]);
  out.sort(function (x, y) { return x[0] - y[0]; });
  return out;
}
function pctOf(id) {
  var c = H().cov[id];
  if (!c || !c.d) return 0;
  return Math.min(100, Math.round(c.r.reduce(function (s, x) { return s + x[1] - x[0]; }, 0) / c.d * 100));
}
function statusOf(id) { return H().heard[id] ? "heard" : (H().pos[id] || pctOf(id) >= 3 ? "part" : "open"); }
function resumeAt(id) { var p = H().pos[id]; return p && p.t > 20 ? Math.max(0, p.t - RESUME_BACK) : 0; }

/* ---------------- player ---------------- */
// un solo elemento audio per tutta l'app: continua a suonare mentre cambi sezione
var P = { id: null, a: null, last: null, wall: 0, saved: 0, want: 0, err: "" };
function player() {
  if (P.a) return P.a;
  var a = P.a = new Audio();
  a.preload = "none";
  a.addEventListener("loadedmetadata", function () {
    if (P.want > 0 && P.want < (a.duration || 1e9) - 5) a.currentTime = P.want;
    P.want = 0;
    a.playbackRate = rate();
  });
  a.addEventListener("seeking", function () { P.last = null; });
  ["seeked", "playing"].forEach(function (ev) { a.addEventListener(ev, function () { P.last = a.currentTime; P.wall = Date.now(); P.err = ""; ui(); }); });
  a.addEventListener("timeupdate", tick);
  a.addEventListener("pause", function () { tick(); P.last = null; persist(); ui(); });
  a.addEventListener("play", ui);
  a.addEventListener("ended", function () {
    tick();
    delete H().pos[P.id];
    persist(); checkHeard(); ui(); WK.softRender();
  });
  a.addEventListener("error", function () { if (P.id && a.getAttribute("src")) fail(); });
  return a;
}
function rate() { return H().rate || 1; }
function fail() {
  P.err = tr(navigator.onLine ? "ho.err" : "ho.offline");
  WK.toast(P.err);
  ui(); WK.softRender();
}
function tick() {
  var a = P.a, now = Date.now(), h = H();
  if (!a || !P.id || a.seeking) return;
  var cur = a.currentTime, dur = isFinite(a.duration) && a.duration > 0 ? a.duration : (get(P.id) || {}).dur || 0;
  if (P.last !== null) {
    var step = cur - P.last;
    // anche a schermo bloccato il passo deve essere compatibile con il tempo trascorso
    if (step > 0 && step <= (now - P.wall) / 1000 * a.playbackRate * 1.3 + 1.5) {
      var c = h.cov[P.id] = h.cov[P.id] || { d: dur, r: [] };
      if (dur) c.d = Math.round(dur);
      c.r = addRange(c.r, [P.last, cur]);
      addTime(step / a.playbackRate);
    }
  }
  if (!a.paused) { P.last = cur; P.wall = now; }
  if (cur > 5 && (!dur || cur < dur - 10)) h.pos[P.id] = { t: Math.round(cur), d: Math.round(dur), at: now };
  if (now - P.saved > 5000) { persist(); checkHeard(); }
  ui();
}
function addTime(s) {
  var tm = H().time, d = WK.today(), before = tm.byDay[d] || 0;
  tm.byDay[d] = Math.round((before + s) * 10) / 10;
  tm.total = Math.round(((tm.total || 0) + s) * 10) / 10;
  var k = Object.keys(tm.byDay);
  if (k.length > 400) { k.sort(); while (k.length > 400) delete tm.byDay[k.shift()]; }
  if (before < STREAK_SEC && tm.byDay[d] >= STREAK_SEC) WK.markStreakActivity(true);   // cinque minuti d'ascolto tengono viva la serie
}
function persist() { P.saved = Date.now(); save(); }
function checkHeard() {
  if (!P.id || H().heard[P.id] || pctOf(P.id) < HEARD_AT) return;
  setHeard(P.id, true, "auto");
  WK.toast(tr("ho.marked"));
  WK.softRender();
}
function setHeard(id, on, how) {
  var h = H();
  if (on) { h.heard[id] = { at: Date.now(), how: how }; keep(id); }
  else { delete h.heard[id]; delete h.cov[id]; delete h.pos[id]; }
  save();
}
function play(id, from) {
  var e = get(id);
  if (!e || kind(e) !== "audio") return;
  var a = player();
  if (!navigator.onLine) WK.toast(tr("ho.offline"));
  if (P.id !== id) {
    if (P.id) { tick(); persist(); }
    P.id = id; P.err = ""; P.last = null;
    P.want = from == null ? resumeAt(id) : from;
    a.src = e.audio;
    a.defaultPlaybackRate = a.playbackRate = rate();
    H().recent = [id].concat((H().recent || []).filter(function (x) { return x !== id; })).slice(0, 12);
    if (e.src === "live") H().snap[id] = snapshot(e); else keep(id);
    save();
    media(e);
  } else if (from != null) a.currentTime = from;
  else if (P.err) { P.want = resumeAt(id); a.load(); }
  var pr = a.play();
  if (pr && pr.catch) pr.catch(function (x) { if (x && x.name !== "AbortError" && x.name !== "NotAllowedError" && !P.err) fail(); ui(); });
  ui();
}
function toggle(id) { if (P.id === id && P.a && !P.a.paused) P.a.pause(); else play(id); }
function skip(s) { if (P.a && P.id) P.a.currentTime = Math.max(0, Math.min(P.a.duration || 1e9, P.a.currentTime + s)); }
function stop() {
  if (!P.a) return;
  P.a.pause(); P.id = null; P.err = "";
  P.a.removeAttribute("src"); P.a.load();
  ui();
}
WK.pauseAudio = function () { if (P.a && !P.a.paused) P.a.pause(); };
window.addEventListener("pagehide", function () { if (P.id) { tick(); persist(); } });
WK.onWipe.push(stop);

// comandi sulla schermata di blocco e sulle cuffie
function media(e) {
  if (!("mediaSession" in navigator)) return;
  try {
    var cover = coverUrl(e);
    navigator.mediaSession.metadata = new MediaMetadata({ title: e.title, artist: e.podTitle, album: "Deutschkasten", artwork: cover ? [{ src: cover, sizes: "512x512" }] : [] });
    var set = function (n, f) { try { navigator.mediaSession.setActionHandler(n, f); } catch (x) {} };
    set("play", function () { play(P.id); }); set("pause", function () { P.a.pause(); });
    set("seekbackward", function () { skip(-15); }); set("seekforward", function () { skip(15); });
    set("seekto", function (d) { if (d.seekTime != null) P.a.currentTime = d.seekTime; });
  } catch (x) {}
}

// aggiorna solo i numeri e i tasti, senza ridisegnare la pagina
var dragging = false;
function ui() {
  var box = el("miniplayer"), e = P.id && get(P.id), on = !!(P.a && !P.a.paused), cur = P.a ? P.a.currentTime : 0, dur = P.a && isFinite(P.a.duration) && P.a.duration || (e && e.dur) || 0;
  var here = e && WK.state.tab === "hoeren" && WK.state.r === "ep/" + P.id, room = /^(schreiben room|lesen read)/.test(document.body.getAttribute("data-page") || "");
  var show = !!e && !here && !room;
  document.body.classList.toggle("has-mini", show);
  box.hidden = !show;
  if (show && box.dataset.id !== P.id + WK.i18n.lang) {
    box.dataset.id = P.id + WK.i18n.lang;
    box.innerHTML = '<span class="mp-line"><i></i></span><button class="mp-open" data-act="go" data-v="hoeren/ep/' + esc(P.id) + '" aria-label="' + tr("ho.openep") + '">' + coverHtml(e) + "<span><b>" + esc(e.title) + "</b><small>" + esc(e.podTitle) + "</small></span></button>" +
      '<button class="mp-btn" data-act="hskip" data-v="-15" aria-label="' + tr("ho.back15") + '">' + icons.rew + "</button>" +
      '<button class="mp-btn mp-play" data-act="hplay" data-id="' + esc(P.id) + '"></button>' +
      '<button class="mp-btn" data-act="hstop" aria-label="' + tr("ho.closeplayer") + '">✕</button>';
  }
  if (show) {
    WK.$(".mp-line i", box).style.width = (dur ? cur / dur * 100 : 0) + "%";
    paint(WK.$(".mp-play", box), on);
  }
  Array.prototype.forEach.call(document.querySelectorAll("#app [data-act=hplay]"), function (b) { paint(b, on && b.getAttribute("data-id") === P.id); });
  if (!here) return;
  var s = el("hpSeek");
  if (s && !dragging) { s.max = Math.floor(dur) || 1; s.value = cur; el("hpCur").textContent = WK.fmtClock(cur); el("hpDur").textContent = WK.fmtClock(dur); }
  var p = el("hpPct"); if (p) p.textContent = tr("ho.auto", { p: pctOf(P.id) });
}
function paint(b, on) {
  if (!b || b.dataset.on === String(on)) return;
  b.dataset.on = on;
  b.innerHTML = (on ? icons.pause : icons.play) + (b.classList.contains("wide") ? "<span>" + (on ? tr("ho.pause") : b.dataset.label || tr("ho.play")) + "</span>" : "");
  b.setAttribute("aria-label", tr(on ? "ho.pause" : "ho.play"));
}
document.addEventListener("input", function (e) { if (e.target.id === "hpSeek") { dragging = true; el("hpCur").textContent = WK.fmtClock(+e.target.value); } else if (e.target.id === "hpVol" && P.a) P.a.volume = +e.target.value; });
document.addEventListener("change", function (e) {
  var t = e.target;
  if (t.id === "hpSeek") { dragging = false; var id = t.getAttribute("data-id"); if (P.id === id) P.a.currentTime = +t.value; else play(id, +t.value); }
  else if (t.id === "hpRate") { H().rate = +t.value; save(); if (P.a) P.a.playbackRate = P.a.defaultPlaybackRate = +t.value; }
});

/* ---------------- player ufficiali incorporati ---------------- */
var EMBEDS = [
  { name: "Spotify", re: /^https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?(?:embed\/)?(episode|show)\/(\w+)/, to: function (m) { return "https://open.spotify.com/embed/" + m[1] + "/" + m[2]; }, h: 232 },
  { name: "Apple Podcasts", re: /^https:\/\/(?:embed\.)?podcasts\.apple\.com\/([^"\s]+)/, to: function (m) { return "https://embed.podcasts.apple.com/" + m[1]; }, h: 175 },
  { name: "YouTube", re: /^https:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/)|youtu\.be\/)([\w-]{11})/, to: function (m) { return "https://www.youtube-nocookie.com/embed/" + m[1]; }, h: 215 },
  { name: "SoundCloud", re: /^https:\/\/(?:w\.soundcloud\.com\/player\/\?url=([^&"\s]+)|(soundcloud\.com\/[^"\s?]+))/, to: function (m) { return "https://w.soundcloud.com/player/?url=" + (m[1] || encodeURIComponent("https://" + m[2])); }, h: 166 }
];
function embedOf(u) {
  u = httpsUrl(u);
  for (var i = 0; u && i < EMBEDS.length; i++) { var m = EMBEDS[i].re.exec(u); if (m) return { name: EMBEDS[i].name, src: EMBEDS[i].to(m), h: EMBEDS[i].h }; }
  return null;
}
function kind(e) { return httpsUrl(e.audio) ? "audio" : embedOf(e.embed) ? "embed" : httpsUrl(e.url) ? "link" : "none"; }

/* ---------------- pezzi grafici ---------------- */
function fmtDur(s) { if (!s) return ""; var m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min"; }
function fmtDate(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString(WK.i18n.locale(), { day: "numeric", month: "short", year: "numeric" });
}
WK.fmtDate = fmtDate;
function coverUrl(e) { return httpsUrl(e.cover) || httpsUrl((index().pod[e.pod] || {}).cover); }
function coverHtml(e) {
  var u = coverUrl(e), c = (e.cats || [])[0] || "x", name = e.podTitle || e.title || "?";
  return '<span class="cover cat-' + esc(c) + '"><i>' + esc(name.replace(/[^A-Za-zÄÖÜäöü0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join("") || "♪") + "</i>" +
    (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />' : "") + "</span>";
}
document.addEventListener("error", function (e) { if (e.target.tagName === "IMG" && e.target.closest(".cover")) e.target.remove(); }, true);
function catName(id) { var c = index().cats.filter(function (x) { return x.id === id; })[0]; return c ? c.name : id; }
function descOf(e) { var ov = H().ov[e.id]; return (ov && ov.desc) || e[WK.i18n.lang] || e.desc || ""; }
function quizPool(e) { return (e.quiz || []).concat(H().qs[e.id] || []); }
function quizAvg(id) { var q = H().quiz[id] || []; return q.length ? Math.round(q.reduce(function (s, x) { return s + x.ok / x.n * 100; }, 0) / q.length) : null; }
function pill(t, cls) { return '<span class="pill ' + (cls || "") + '">' + t + "</span>"; }

function card(e, opts) {
  opts = opts || {};
  var st = statusOf(e.id), p = pctOf(e.id), k = kind(e);
  var h = '<article class="epcard' + (st === "heard" ? " isheard" : "") + '"><button class="epmain" data-act="go" data-v="hoeren/ep/' + esc(e.id) + '">' + coverHtml(e) +
    '<span class="eptxt"><b>' + esc(e.title) + "</b><small>" + esc([e.podTitle, fmtDate(e.date), fmtDur(e.dur)].filter(Boolean).join(" · ")) + "</small>" +
    (opts.slim ? "" : '<span class="epdesc">' + esc(descOf(e)) + "</span>") +
    '<span class="epmeta">' + pill(esc(e.level), "lvl") + (opts.slim ? "" : (e.cats || []).slice(0, 1).map(function (c) { return pill(esc(catName(c))); }).join("")) +
    (quizPool(e).length ? pill("Quiz", "quiz") : "") + (k !== "audio" ? pill(tr("ho.p." + (k === "embed" ? "embed" : "link"))) : "") +
    (st === "heard" ? pill("✓ " + tr("ho.heard"), "ok") : st === "part" ? pill(tr("ho.heardpct", { p: p }), "part") : "") +
    (H().fav[e.id] ? '<span class="favdot" aria-label="' + tr("ho.s.fav") + '">' + icons.heart + "</span>" : "") + "</span></span></button>" +
    (k === "audio" ? '<button class="playbtn" data-act="hplay" data-id="' + esc(e.id) + '" aria-label="' + tr("ho.play") + '">' + icons.play + "</button>" : "");
  if (st === "part" && p) h += '<span class="epline"><i style="width:' + p + '%"></i></span>';
  if (opts.feed) h += '<div class="epfeed"><button class="tinybtn" data-act="himport" data-id="' + esc(e.id) + '">' + tr("ho.import") + '</button><button class="tinybtn" data-act="hignore" data-id="' + esc(e.id) + '">' + tr("ho.ignore") + "</button></div>";
  return h + "</article>";
}
function cards(list, opts) { return '<div class="eplist">' + list.map(function (e) { return card(e, opts); }).join("") + "</div>"; }
function sec(title, more, body) {
  return body ? '<div class="sechead"><h2 class="section-h">' + title + "</h2>" + (more ? '<button class="linkbtn" data-act="' + (more[2] || "go") + '" data-v="' + more[0] + '">' + more[1] + "</button>" : "") + "</div>" + body : "";
}
function empty(key) { return '<div class="empty"><p>' + tr(key) + "</p></div>"; }

/* ---------------- statistiche ---------------- */
function sumDays(n) { var tm = H().time, s = 0, d = WK.today(); for (var i = 0; i < n; i++) s += tm.byDay[WK.addDays(d, -i)] || 0; return s; }
function hoerenWords() { return WK.allItems().filter(function (i) { return (i.srcs || []).some(function (s) { return s.k === "hoeren"; }); }); }
function statBox(v, label, act) { return '<div class="statbox"' + (act ? ' role="button" tabindex="0" data-act="go" data-v="' + act + '"' : "") + "><b>" + v + "</b><span>" + label + "</span></div>"; }
WK.statBox = statBox;
// minuti di ascolto come la scheda del tempo nell'app, ma più piccola; sotto solo tre numeri
var RANGES = { today: 1, week: 7, month: 30, all: 0 };
function statsHtml() {
  var h = H(), r = RANGES.hasOwnProperty(h.range) ? h.range : "week";
  return '<div class="timecard mini"><div class="seg" role="tablist" aria-label="' + tr("pr.period") + '">' + Object.keys(RANGES).map(function (k) {
    return '<button role="tab" class="' + (k === r ? "on" : "") + '" aria-selected="' + (k === r) + '" data-act="hrange" data-v="' + k + '">' + tr("pr." + k) + "</button>";
  }).join("") + '</div><p><b>' + WK.fmtTime(RANGES[r] ? sumDays(RANGES[r]) : h.time.total || 0) + "</b> " + tr("ho.x.time") + "</p></div>" +
    '<div class="statgrid">' + statBox(Object.keys(h.heard).length, tr("ho.x.heard"), "hoeren/gehoert") + statBox(hoerenWords().length, tr("ho.x.words"), "hoeren/wortschatz") + statBox(Object.keys(h.fav).length, tr("ho.x.fav"), "hoeren/favoriten") + "</div>";
}
A.hrange = function (v) { H().range = v; save(); F.redraw("hrange", v); };
WK.stats.push(function () { return '<h2 class="section-h">Hören</h2>' + statsHtml(); });

/* ---------------- pagine ---------------- */
var SUBS = ["uebersicht", "entdecken", "favoriten", "gehoert", "wortschatz"];
function head(sub) {
  var cur = sub || "uebersicht";
  return WK.topbar("Hören", WK.i18n.lang === "it" && cur !== "uebersicht" ? tr("ho." + cur + ".h") : tr("ho.sub"), { back: false }) +
    WK.subTabs(SUBS.map(function (s) { return [s, tr("ho." + s)]; }), cur, "hsub");
}
A.hsub = function (s) { WK.go(s === "uebersicht" ? "hoeren" : "hoeren/" + s, { replace: true }); };

function byDate(a, b) { return (a.date || "") < (b.date || "") ? 1 : -1; }
function resumable() {
  var h = H();
  return Object.keys(h.pos).filter(function (id) { return h.pos[id].t > 20 && !h.heard[id] && get(id) && !get(id).hidden && get(id).src !== "live"; }).sort(function (a, b) { return h.pos[b].at - h.pos[a].at; }).map(get);
}
// il numero su Start conta solo le novità adatte al livello obiettivo
function freshNews() { return index().news.filter(function (e) { return (e.date || "").slice(0, 10) > H().seen && F.levelIn(e.level, F.GOAL); }); }

function viewUebersicht() {
  var h = head(), x = index(), live = x.live[0], res = resumable().slice(0, 2);
  h += '<p class="lead">' + tr("ho.intro") + "</p>";
  // appuntamenti di ogni giorno in tedesco semplice: l'ultima puntata di ognuno
  var daily = x.pods.filter(function (p) { return p.daily && !p.hidden; }).map(function (p) { return x.news.filter(function (e) { return e.pod === p.id; })[0]; }).filter(Boolean), day = {};
  daily.forEach(function (e) { day[e.id] = 1; });
  function when(e) { return new Date(e.date).toLocaleDateString(WK.i18n.locale(), { weekday: "short", day: "numeric", month: "short" }); }
  h += sec(tr("ho.daily"), null, daily.length || live ? '<section class="daycard">' + daily.concat(live || []).map(function (e) {
    var ok = statusOf(e.id) === "heard";
    return '<div class="dayrow">' + (e.src === "live" ? '<div class="daymain">' : '<button class="daymain" data-act="go" data-v="hoeren/ep/' + esc(e.id) + '">') + coverHtml(e) + "<span><b>" + esc(e.podTitle) + "</b><small>" + (ok ? "✓ " : "") + esc([e.src === "live" ? tr("ho.live") : when(e), fmtDur(e.dur || 100), e.level].join(" · ")) + "</small></span>" + (e.src === "live" ? "</div>" : "</button>") +
      '<button class="playbtn" data-act="hplay" data-id="' + esc(e.id) + '" aria-label="' + tr("ho.play") + '">' + icons.play + "</button></div>";
  }).join("") + "</section>" : "");
  h += sec(tr("ho.continue"), null, res.length ? cards(res, { slim: true }) : "");
  h += sec(tr("ho.cats"), null, '<div class="catgrid">' + x.cats.map(function (c) {
    var n = inCat(c.id, f.level).length || inCat(c.id, "").length;
    return n ? '<button class="catbox cat-' + esc(c.id) + '" data-act="hcat" data-v="' + esc(c.id) + '"><b>' + esc(c.short || c.name) + "</b><i>" + n + "</i></button>" : "";
  }).join("") + "</div>");
  function fit(e) { return F.levelIn(e.level, F.GOAL) ? 0 : 1; }
  var rec = x.list.filter(function (e) { return e.featured && statusOf(e.id) === "open"; }).sort(function (a, b) { return fit(a) - fit(b); });
  // metto in evidenza un episodio per categoria, prima quelli adatti al livello obiettivo
  var used = {}, pick = [];
  x.cats.forEach(function (c) { var f = rec.filter(function (e) { return !used[e.id] && e.cats[0] === c.id; })[0]; if (f && pick.length < 5) { used[f.id] = 1; pick.push(f); } });
  rec.forEach(function (e) { if (pick.length < 5 && !used[e.id]) { used[e.id] = 1; pick.push(e); } });
  h += sec(tr("ho.featured"), null, pick.length ? cards(pick.sort(function (a, b) { return fit(a) - fit(b); })) : "");
  h += sec(tr("ho.latest"), ["entdecken", tr("ho.showall"), "hsub"], cards(x.list.slice().sort(function (a, b) { return (H().imp[b.id] || b).at - (H().imp[a.id] || a).at || byDate(a, b); }).slice(0, 4), { slim: true }));
  var news = x.news.filter(function (e) { return !day[e.id] && !fit(e); }).concat(x.news.filter(function (e) { return !day[e.id] && fit(e); })).slice(0, 3);
  if (news.length) h += sec(tr("ho.feednew"), ["feed", tr("ho.showall"), "hfeed"], cards(news, { slim: true, feed: true }));
  var recent = (H().recent || []).map(get).filter(function (e) { return e && !e.hidden && e.src !== "live"; }).slice(0, 3);
  h += sec(tr("ho.recent"), ["gehoert", tr("ho.gehoert"), "hsub"], recent.length ? cards(recent, { slim: true }) : "");
  h += sec(tr("ho.stats"), null, statsHtml());
  h += '<button class="rowlink" data-act="go" data-v="hoeren/pods"><span>' + tr("ho.pods") + "</span><small>" + tr("set.pods.h") + "</small></button>";
  return h + '<p class="setnote">' + tr("ho.stream") + "</p>";
}

/* ---- Entdecken: ricerca e filtri ---- */
function blank(src) { return { q: "", cats: [], level: F.GOAL, dur: "", status: "", pod: "", sort: "new", src: src || "cat", open: !!(f && f.open) }; }
var f = blank(), limit = 24;
function inCat(id, level) { return index().list.filter(function (e) { return e.cats.indexOf(id) !== -1 && F.levelIn(e.level, level); }); }
var DUR = { d1: [0, 600], d2: [600, 1200.01], d3: [1200.01, 2400.01], d4: [2400.01, 1e9] };
var SORT = { "new": byDate, old: function (a, b) { return !a.date || !b.date ? byDate(a, b) : -byDate(a, b); }, short: function (a, b) { return (a.dur || 1e9) - (b.dur || 1e9); }, long: function (a, b) { return (b.dur || 0) - (a.dur || 0); }, az: function (a, b) { return a.title.replace(/^\W+/, "").localeCompare(b.title.replace(/^\W+/, ""), "de"); } };
function found() {
  var q = WK.fold(f.q);
  return (f.src === "feed" ? index().news : index().list).filter(function (e) {
    if (f.cats.length && !f.cats.some(function (c) { return e.cats.indexOf(c) !== -1; })) return false;
    if (!F.levelIn(e.level, f.level)) return false;
    if (f.pod && e.pod !== f.pod) return false;
    if (f.dur && !(e.dur && e.dur >= DUR[f.dur][0] && e.dur < DUR[f.dur][1])) return false;
    if (f.status === "fav" ? !H().fav[e.id] : f.status && statusOf(e.id) !== f.status) return false;
    return !q || WK.fold([e.title, e.podTitle, e.desc, e.it, e.de, e.cats.map(catName).join(" ")].join(" ")).indexOf(q) !== -1;
  }).sort(SORT[f.sort]);
}
function filterCount() { return ["dur", "status", "pod"].filter(function (k) { return f[k]; }).length; }
function listHtml() {
  var list = found(), n = filterCount();
  return '<div class="resultline"><span aria-live="polite">' + tr("ho.n", { n: list.length }) + " · " + F.levelText(f.level) + '</span><button class="linkbtn" data-act="hfilter">' + tr("lx.order", { x: tr("ho.o." + f.sort) }) + "</button></div>" +
    (list.length ? cards(list.slice(0, limit), { feed: f.src === "feed" }) + (list.length > limit ? '<button class="btn ghost block" style="margin-top:10px" data-act="hmore">' + tr("le.more") + "</button>" : "")
      : '<div class="empty"><strong>' + tr("ho.none") + "</strong><p>" + tr("ho.none.p") + "</p>" + (n || f.q || f.cats.length || f.level !== F.GOAL ? '<button class="btn" data-act="hreset">' + tr("fl.reset") + "</button>" : '<button class="btn ghost" data-act="hlev" data-v="">' + tr("fl.showall") + "</button>") + "</div>");
}
function viewEntdecken() {
  var x = index(), n = filterCount();
  var h = head("entdecken") + '<div class="searchrow"><label class="search">' + icons.search + '<input id="hSearch" type="search" enterkeyhint="search" value="' + esc(f.q) + '" placeholder="' + tr("ho.search") + '" aria-label="' + tr("ho.search") + '" /></label>' +
    '<button class="iconbtn' + (n ? " on" : "") + '" style="height:var(--tap)" data-act="hfilter">' + (n ? tr("ho.filter.n", { n: n }) : tr("ho.filter")) + "</button></div>";
  h += '<div class="seg two" role="tablist" style="margin:12px 0 0">' + [["cat", tr("ho.catalog"), x.list.length], ["feed", tr("ho.feednew"), x.news.length]].map(function (o) {
    return '<button role="tab" aria-selected="' + (f.src === o[0]) + '" class="' + (f.src === o[0] ? "on" : "") + '" data-act="hsrc" data-v="' + o[0] + '">' + o[1] + " · " + o[2] + "</button>";
  }).join("") + "</div>";
  // solo le categorie che hanno episodi in questo elenco
  var pool = f.src === "feed" ? x.news : x.list, cats = x.cats.filter(function (c) { return f.cats.indexOf(c.id) !== -1 || pool.some(function (e) { return e.cats.indexOf(c.id) !== -1; }); }).map(function (c) { return { id: c.id, name: c.short || c.name }; });
  h += '<div class="filters">' + F.levelBar("hlev", f.level) + F.chips(cats, f.cats, { act: "hsetcat", more: "hcats", open: f.open, label: tr("fl.cat") }) + "</div>";
  return h + '<div id="hList">' + listHtml() + "</div>";
}
document.addEventListener("input", function (e) { if (e.target.id === "hSearch") { f.q = e.target.value; limit = 24; el("hList").innerHTML = listHtml(); ui(); } });
function openFilter() {
  function group(key, label, opts) {
    return '<div class="field"><label>' + label + '</label><div class="pickrow">' + opts.map(function (o) {
      return '<button class="pick ' + (f[key] === o[0] ? "on" : "") + '" aria-pressed="' + (f[key] === o[0]) + '" data-act="hset" data-id="' + key + '" data-v="' + esc(o[0]) + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div></div>";
  }
  var any = [["", tr("ho.f.any")]];
  var h = '<span id="hfMark" class="sr"></span>' + WK.sheetHead(tr("ho.filter"));
  h += group("sort", tr("ho.f.sort"), Object.keys(SORT).map(function (k) { return [k, tr("ho.o." + k)]; }));
  h += group("dur", tr("ho.f.dur"), any.concat(Object.keys(DUR).map(function (k) { return [k, tr("ho." + k)]; })));
  h += group("status", tr("ho.f.status"), any.concat(["open", "part", "heard", "fav"].map(function (k) { return [k, tr("ho.s." + k)]; })));
  h += group("pod", tr("ho.f.pod"), any.concat(index().pods.filter(function (p) { return !p.hidden && !p.live; }).map(function (p) { return [p.id, p.title]; })));
  h += '<p class="setnote">' + tr("ho.level.h") + '</p><div class="sheet-actions"><button class="btn ghost" data-act="hreset">' + tr("lx.reset") + '</button><button class="btn" data-act="closesheet">' + tr("ho.n", { n: found().length }) + "</button></div>";
  WK.openSheet(h, !!(WK.sheet() && WK.sheet().querySelector("#hfMark")));
}
function refilter() { limit = 24; if (WK.sheet()) openFilter(); WK.render(true); }
Object.assign(A, {
  hfilter: openFilter,
  hset: function (v, k) { f[k] = v; refilter(); },
  hlev: function (v) { f.level = v; limit = 24; F.redraw("hlev", v); },
  hsetcat: function (v) { F.toggle(f.cats, v); limit = 24; F.redraw("hsetcat", v); },
  hcats: function () { f.open = !f.open; F.redraw("hcats"); },
  hsrc: function (v) { f.src = v; refilter(); },
  hreset: function () { f = blank(f.src); refilter(); },
  hmore: function () { limit += 24; WK.render(true); },
  // scorciatoia dalla panoramica: tengo il livello scelto, a meno che lì quella categoria sia vuota
  hcat: function (v) { var l = f.level; f = blank("cat"); f.cats = [v]; f.level = inCat(v, l).length ? l : ""; limit = 24; WK.go("hoeren/entdecken"); },
  hfeed: function () { var l = f.level; f = blank("feed"); f.level = l; limit = 24; WK.go("hoeren/entdecken"); }
});

function viewFavoriten() {
  var ids = Object.keys(H().fav).sort(function (a, b) { return H().fav[b] - H().fav[a]; }), list = ids.map(get).filter(Boolean);
  return head("favoriten") + '<div class="resultline"><span>' + tr("ho.n", { n: list.length }) + "</span></div>" + (list.length ? cards(list) : empty("ho.none.fav"));
}
var gTab = "heard";
function viewGehoert() {
  var h = H(), list;
  if (gTab === "heard") list = Object.keys(h.heard).sort(function (a, b) { return h.heard[b].at - h.heard[a].at; }).map(get).filter(Boolean);
  else if (gTab === "part") list = resumable();
  else list = index().list.filter(function (e) { return statusOf(e.id) === "open"; }).sort(byDate);
  return head("gehoert") + '<div class="seg three" role="tablist" style="margin-top:12px">' + [["heard", "ho.s.heard"], ["part", "ho.s.part"], ["open", "ho.s.open"]].map(function (o) {
    return '<button role="tab" aria-selected="' + (gTab === o[0]) + '" class="' + (gTab === o[0] ? "on" : "") + '" data-act="hgtab" data-v="' + o[0] + '">' + tr(o[1]) + "</button>";
  }).join("") + '</div><div class="resultline"><span>' + tr("ho.n", { n: list.length }) + "</span></div>" + (list.length ? cards(list) : empty("ho.none." + gTab));
}
A.hgtab = function (v) { gTab = v; WK.render(true); };

function viewWortschatz() {
  var words = hoerenWords(), h = head("wortschatz"), groups = {}, order = [];
  if (!words.length) return h + empty("ho.none.words");
  words.forEach(function (w) {
    w.srcs.filter(function (s) { return s.k === "hoeren"; }).forEach(function (s) {
      var k = s.ep || s.title;
      if (!groups[k]) { groups[k] = { s: s, w: [] }; order.push(k); }
      groups[k].w.push(w);
    });
  });
  h += '<div class="resultline"><span>' + tr("ho.words.n", { n: words.length }) + '</span></div><button class="btn block" data-act="hrev" data-v="">' + tr("ho.words.rev") + "</button>";
  // per podcast, poi per episodio
  order.sort(function (a, b) { return String(groups[a].s.pod).localeCompare(groups[b].s.pod, "de"); });
  var pod = null;
  order.forEach(function (k) {
    var g = groups[k];
    if (g.s.pod !== pod) { pod = g.s.pod; h += '<h2 class="section-h">' + esc(pod || "Podcast") + "</h2>"; }
    h += '<div class="group-h"><button class="linkbtn" style="text-align:left" data-act="go" data-v="hoeren/ep/' + esc(g.s.ep) + '">' + esc(g.s.title) + '</button><button class="linkbtn" data-act="hrev" data-v="' + esc(k) + '">' + tr("home.go") + "</button></div>";
    h += '<div class="list">' + g.w.map(WK.entryHtml).join("") + "</div>";
  });
  return h;
}
A.hrev = function (k) {
  var list = hoerenWords().filter(function (w) { return !k || w.srcs.some(function (s) { return (s.ep || s.title) === k; }); });
  WK.state.ret = { path: "hoeren/" + (WK.state.r || ""), label: "Hören" };
  WK.startSession(list, "Hören");
};

/* ---- scheda dell'episodio ---- */
var delAsk = null, embedOn = null;
function playerHtml(e) {
  var k = kind(e), id = esc(e.id);
  if (k === "audio") {
    var on = P.id === e.id, cur = on && P.a ? P.a.currentTime : resumeAt(e.id), dur = e.dur || (H().pos[e.id] || {}).d || 0, vol = "";
    // su iPhone il volume si regola solo con i tasti: lì il cursore non servirebbe
    try { var t = document.createElement("audio"); t.volume = 0.5; if (t.volume === 0.5 && !("ontouchstart" in window)) vol = '<label class="hpvol">' + icons.sound + '<input id="hpVol" type="range" min="0" max="1" step="0.05" value="' + (P.a ? P.a.volume : 1) + '" aria-label="' + tr("ho.volume") + '" /></label>'; } catch (x) {}
    var label = !on && cur > 0 ? tr("ho.resume", { x: WK.fmtClock(cur) }) : tr("ho.play");
    return '<section class="hplayer"><input id="hpSeek" type="range" min="0" max="' + (Math.floor(dur) || 1) + '" value="' + Math.floor(cur) + '" data-id="' + id + '" aria-label="' + tr("ho.seek") + '" />' +
      '<div class="hptimes"><span id="hpCur">' + WK.fmtClock(cur) + '</span><span id="hpDur">' + WK.fmtClock(dur) + "</span></div>" +
      '<div class="hpctl"><button class="iconbtn round" data-act="hskip" data-v="-15" aria-label="' + tr("ho.back15") + '">' + icons.rew + "<small>15</small></button>" +
      '<button class="playbtn wide" data-act="hplay" data-id="' + id + '" data-label="' + esc(label) + '" aria-label="' + esc(label) + '">' + icons.play + "<span>" + esc(label) + "</span></button>" +
      '<button class="iconbtn round" data-act="hskip" data-v="15" aria-label="' + tr("ho.fwd15") + '">' + icons.fwd + "<small>15</small></button></div>" +
      '<div class="hpopts"><label>' + tr("ho.speed") + ' <select id="hpRate">' + [0.75, 0.9, 1, 1.1, 1.25, 1.5].map(function (r) { return '<option value="' + r + '"' + (r === rate() ? " selected" : "") + ">" + String(r).replace(".", ",") + "×</option>"; }).join("") + "</select></label>" + vol +
      (!on && cur > 0 ? '<button class="linkbtn" data-act="hfrom0" data-id="' + id + '">' + tr("ho.fromstart") + "</button>" : "") + "</div>" +
      (on && P.err ? '<p class="bkstatus warn">' + esc(P.err) + "</p>" : "") + "</section>";
  }
  if (k === "embed") {
    var m = embedOf(e.embed);
    return '<section class="hplayer">' + (embedOn === e.id ? '<iframe src="' + esc(m.src) + '" height="' + m.h + '" title="' + esc(m.name) + '" loading="lazy" allow="autoplay; encrypted-media; clipboard-write; fullscreen" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms" referrerpolicy="strict-origin-when-cross-origin"></iframe>'
      : '<button class="btn block" data-act="hembed" data-id="' + id + '">' + tr("ho.embed.load", { x: m.name }) + "</button>") + '<p class="setnote">' + tr("ho.embed.p", { x: m.name }) + "</p></section>";
  }
  if (k === "link") return '<section class="hplayer"><a class="btn block" href="' + esc(httpsUrl(e.url)) + '" target="_blank" rel="noopener noreferrer">' + tr("ok.orig") + " " + icons.ext + '</a><p class="setnote">' + tr("ho.link.p") + "</p></section>";
  return '<p class="bkstatus warn">' + tr("ho.nolink") + "</p>";
}
function wordRow(w, i, e) {
  var twin = WK.findDuplicate(w), g = w.type === "sostantivo" ? "var(--" + w.articolo + ")" : "var(--neutral)";
  return '<div class="wordrow" style="--g:' + g + '"><span><b>' + (w.articolo ? '<span class="art">' + w.articolo + "</span> " : "") + esc(w.german) + "</b><small>" + esc(w.italian) + "</small></span>" +
    (twin ? '<span class="pill ok">✓ ' + tr("ho.words.in") + "</span>" : '<button class="tinybtn" data-act="hword" data-v="' + i + '" data-id="' + esc(e.id) + '" aria-label="' + esc(tr("ho.word") + ": " + w.german) + '">+</button>') + "</div>";
}
function viewEp(id) {
  var e = get(id);
  if (!e) return WK.topbar("Hören", "") + (WK.data.hoeren && !WK.data.hoeren.error ? empty("ho.none") : WK.need("hoeren") || empty("ho.none"));
  var h0 = H(), pool = quizPool(e), tries = h0.quiz[id] || [], pct = pctOf(id), heard = !!h0.heard[id], sid = esc(id);
  var h = WK.topbar(e.podTitle || "Hören", "Hören");
  h += '<section class="ephead">' + coverHtml(e) + "<div><h2>" + esc(e.title) + "</h2><p>" + esc([fmtDate(e.date), fmtDur(e.dur)].filter(Boolean).join(" · ")) + '</p><div class="epmeta">' + pill(esc(e.level), "lvl") + e.cats.map(function (c) { return pill(esc(catName(c))); }).join("") + "</div></div></section>";
  h += '<p class="lead">' + esc(descOf(e)) + "</p>" + playerHtml(e);
  h += '<div class="eptools"><button class="tinybtn ' + (h0.fav[id] ? "on" : "") + '" aria-pressed="' + !!h0.fav[id] + '" data-act="hfav" data-id="' + sid + '">' + icons.heart + " " + tr(h0.fav[id] ? "ho.fav.on" : "ho.fav.add") + "</button>" +
    '<button class="tinybtn ' + (heard ? "on" : "") + '" aria-pressed="' + heard + '" data-act="hheard" data-id="' + sid + '">' + icons.check + " " + tr(heard ? "ho.unmark" : "ho.mark") + "</button>" +
    (e.src === "feed" || e.src === "snap" ? '<button class="tinybtn" data-act="himport" data-id="' + sid + '">+ ' + tr("ho.import") + "</button>" : "") + "</div>";
  if (kind(e) === "audio") h += '<p class="setnote"><span id="hpPct">' + tr("ho.auto", { p: pct }) + "</span>. " + tr("ho.auto.h") + "</p>";

  // quiz
  h += '<section class="panel"><h3>' + tr("ho.quiz.t") + "</h3>";
  if (pool.length) {
    h += "<p>" + tr("ho.quiz.p", { n: pool.length }) + '</p><button class="btn block" data-act="hquiz" data-id="' + sid + '">' + tr("ho.quiz") + "</button>";
    if (tries.length) h += '<p class="setnote">' + tr("ho.quiz.best", { n: tries.length, p: quizAvg(id) }) + '</p><div class="tries" aria-label="' + tr("ho.quiz.hist") + '">' + tries.slice(-8).reverse().map(function (x) { return "<span><b>" + Math.round(x.ok / x.n * 100) + "%</b> " + x.ok + "/" + x.n + " · " + fmtDate(new Date(x.at).toISOString()) + "</span>"; }).join("") + "</div>";
    h += '<button class="linkbtn" data-act="go" data-v="hoeren/make/' + sid + '">' + tr("ho.quiz.edit") + "</button>";
  } else h += "<p><b>" + tr("ho.quiz.no") + "</b> " + tr("ho.quiz.why") + '</p><button class="btn ghost block" data-act="go" data-v="hoeren/make/' + sid + '">' + tr("ho.quiz.make") + "</button>";
  h += "</section>";

  // parole
  var mine = hoerenWords().filter(function (w) { return w.srcs.some(function (s) { return s.ep === id; }); });
  h += '<section class="panel"><h3>' + tr("ho.wortschatz") + '</h3><button class="btn block" data-act="hword" data-v="" data-id="' + sid + '">' + tr("ho.word") + '</button><div class="subh">' + tr("sm.h") + '</div><p class="setnote" style="margin-top:0">' + tr("sm.h.ho") + "</p>" + WK.capBar(function () {
    var s = { k: "hoeren", ep: id, title: e.title, pod: e.podTitle };
    if (P.id === id && P.a && P.a.currentTime > 1) s.t = Math.round(P.a.currentTime);
    return s;
  });
  if ((e.words || []).length) h += '<div class="subh">' + tr("ho.words") + '</div><p class="setnote" style="margin-top:0">' + tr("ho.words.h") + "</p>" + e.words.map(function (w, i) { return wordRow(w, i, e); }).join("");
  if (mine.length) h += '<div class="subh">' + tr("ho.words.mine") + "</div>" + mine.map(function (w) { return '<div class="wordrow" style="--g:' + WK.genderVar(w) + '"><span><b>' + esc(WK.headword(w)) + "</b><small>" + esc(w.italian) + "</small></span></div>"; }).join("") + '<button class="btn ghost block" style="margin-top:10px" data-act="hrev" data-v="' + sid + '">' + tr("ho.words.rev") + "</button>";
  h += "</section>";

  // link e gestione
  var links = [[e.url, "ho.page"], [e.text, "ho.text"], [(index().pod[e.pod] || {}).url, "ho.pods.site"]].filter(function (l) { return httpsUrl(l[0]); });
  h += '<div class="linklist">' + links.map(function (l) { return '<a class="rowlink" href="' + esc(httpsUrl(l[0])) + '" target="_blank" rel="noopener noreferrer"><span>' + tr(l[1]) + "</span>" + icons.ext + "</a>"; }).join("") + "</div>";
  h += '<p class="setnote">' + tr("ho.o." + (e.src === "snap" || e.src === "live" ? "feed" : e.src)) + (e.mod ? " · " + tr("ho.o.mod") : "") + (kind(e) === "audio" ? " · " + tr("ho.stream") : "") + "</p>";
  h += '<div class="detail-actions">' + (e.src === "live" ? "" : '<button class="tinybtn" data-act="hedit" data-id="' + sid + '">' + icons.pencil + " " + tr("ho.edit") + "</button>") +
    (e.mod ? '<button class="tinybtn" data-act="hreseted" data-id="' + sid + '">' + tr("ho.reset") + "</button>" : "") +
    (inCatalog(e) ? '<button class="tinybtn danger" data-act="hdel" data-id="' + sid + '">' + icons.trash + " " + tr(delAsk === id ? "ho.del.q" : "ho.del") + "</button>" : "") + "</div>";
  return h;
}
Object.assign(A, {
  hplay: function (v, id) { toggle(id); },
  hskip: function (v) { skip(+v); },
  hstop: stop,
  hfrom0: function (v, id) { play(id, 0); },
  hembed: function (v, id) { WK.pauseAudio(); embedOn = id; keep(id); save(); WK.render(true); },
  hfav: function (v, id) { var h = H(); if (h.fav[id]) delete h.fav[id]; else { h.fav[id] = Date.now(); keep(id); } save(); dirty(); WK.render(true); },
  hheard: function (v, id) { setHeard(id, !H().heard[id], "man"); dirty(); WK.render(true); },
  himport: function (v, id) { if (importEp(id)) { WK.toast(tr("ho.import.ok")); WK.render(true); } },
  hignore: function (v, id) { H().hid[id] = 1; save(); dirty(); WK.render(true); },
  hreseted: function (v, id) { delete H().ov[id]; save(); dirty(); WK.toast(tr("ho.reset.ok")); WK.render(true); },
  hdel: function (v, id) {
    if (delAsk !== id) { delAsk = id; WK.render(true); return; }
    var h = H(), e = get(id);
    keep(id); if (!h.snap[id]) h.snap[id] = snapshot(e);     // ascolti, quiz e parole restano leggibili
    h.own = h.own.filter(function (x) { return x.id !== id; });
    delete h.imp[id]; h.hid[id] = 1;
    delAsk = null; save(); dirty();
    WK.toast(tr("ho.del.ok")); WK.back();
  },
  hword: function (v, id) {
    var e = get(id), w = v === "" ? {} : Object.assign({}, e.words[+v]);
    w.srcs = [{ k: "hoeren", ep: id, title: e.title, pod: e.podTitle }];
    if (v === "" && P.id === id && P.a && P.a.currentTime > 1) w.srcs[0].t = Math.round(P.a.currentTime);
    keep(id); save();
    WK.openForm(Object.assign({ articolo: "die", type: "sostantivo" }, w));
  }
});

/* ---- Verständnisquiz ---- */
var qz = null;
A.hquiz = function (v, id) {
  var e = get(id), pool = WK.shuffle(quizPool(e)), n = Math.min(store.prefs.quizN || 5, pool.length);
  // la domanda generale per prima, il resto a caso
  pool.sort(function (a, b) { return (b.k === "global") - (a.k === "global"); });
  qz = { id: id, i: 0, ans: [], done: false, qs: pool.slice(0, n).map(function (q) { return Object.assign({}, q, { order: q.t === "tf" ? [true, false] : WK.shuffle(q.o.map(function (o, i) { return i; })) }); }) };
  WK.pauseAudio();
  if (WK.state.r === "quiz/" + id) WK.render(); else WK.go("hoeren/quiz/" + id);
};
function optText(q, o) { return q.t === "tf" ? tr(o ? "ho.quiz.true" : "ho.quiz.false") : q.o[o]; }
function viewQuiz(id) {
  var e = get(id), h = WK.topbar(tr("ho.quiz.t"), e ? e.title : "");
  if (!e || !qz || qz.id !== id) return h + '<div class="empty"><button class="btn" data-act="' + (e && quizPool(e).length ? "hquiz" : "back") + '" data-id="' + esc(id) + '">' + tr(e && quizPool(e).length ? "ho.quiz" : "ok.back") + "</button></div>";
  if (qz.done) {
    var ok = qz.qs.filter(function (q, i) { return qz.ans[i] === q.a; }).length, n = qz.qs.length;
    h += '<div class="sessiondone"><div class="big">' + Math.round(ok / n * 100) + '%</div><p style="margin:4px 0 0">' + tr("ho.quiz.res", { a: ok, b: n - ok }) + "</p></div>";
    h += qz.qs.map(function (q, i) {
      var good = qz.ans[i] === q.a;
      return '<div class="qres ' + (good ? "ok" : "no") + '"><small>' + tr("ho.k." + (q.k || "detail")) + "</small><b>" + esc(q.q) + "</b>" +
        "<p>" + (good ? "✓ " : "✗ ") + esc(tr("ho.quiz.yours", { x: qz.ans[i] === undefined ? tr("ho.quiz.skip") : optText(q, qz.ans[i]) })) + "</p>" + (good ? "" : "<p>" + esc(tr("ho.quiz.right", { x: optText(q, q.a) })) + "</p>") +
        '<p class="why">' + esc(q[WK.i18n.lang] || q.it || q.de || "") + "</p></div>";
    }).join("");
    return h + '<div class="sheet-actions"><button class="btn ghost" data-act="hquiz" data-id="' + esc(id) + '">' + tr("ho.quiz.again") + '</button><button class="btn" data-act="back">' + tr("ho.quiz.toep") + "</button></div>";
  }
  var q = qz.qs[qz.i], last = qz.i === qz.qs.length - 1;
  h += '<div class="progressbar" aria-hidden="true"><i style="width:' + qz.i / qz.qs.length * 100 + '%"></i></div><div class="resultline"><span>' + tr("ho.quiz.of", { a: qz.i + 1, b: qz.qs.length }) + "</span><span>" + tr("ho.k." + (q.k || "detail")) + "</span></div>";
  h += '<div class="qcard"><div class="qtext" lang="de">' + esc(q.q) + '</div><div class="qopts">' + q.order.map(function (o, n) {
    return '<button class="qopt' + (qz.ans[qz.i] === o ? " chosen" : "") + '" aria-pressed="' + (qz.ans[qz.i] === o) + '" data-act="hans" data-v="' + n + '"><span class="k">' + (n + 1) + "</span>" + esc(optText(q, o)) + "</button>";
  }).join("") + "</div></div>";
  return h + '<div class="sheet-actions">' + (qz.i ? '<button class="btn ghost" data-act="hqprev">' + tr("ok.back") + "</button>" : "") + '<button class="btn" data-act="hqnext"' + (qz.ans[qz.i] === undefined ? " disabled" : "") + ">" + tr(last ? "ho.quiz.end" : "gr.next") + "</button></div>";
}
Object.assign(A, {
  hans: function (n) { qz.ans[qz.i] = qz.qs[qz.i].order[+n]; WK.render(true); },
  hqprev: function () { qz.i--; WK.render(); },
  hqnext: function () {
    if (qz.ans[qz.i] === undefined) return;
    if (qz.i < qz.qs.length - 1) { qz.i++; WK.render(); return; }
    qz.done = true;
    var h = H(), list = h.quiz[qz.id] = h.quiz[qz.id] || [];
    list.push({ at: Date.now(), n: qz.qs.length, ok: qz.qs.filter(function (q, i) { return qz.ans[i] === q.a; }).length });
    if (list.length > 40) list.shift();
    keep(qz.id); save();
    WK.markStreakActivity();
    WK.render();
  }
});

/* ---- preparare un quiz: solo da una trascrizione ---- */
var mk = { tf: false, val: true };
function viewMake(id) {
  var e = get(id), h = WK.topbar(tr("ho.quiz.make"), e ? e.title : "");
  if (!e) return h + empty("ho.none");
  var tx = H().tx[id] || "", mine = H().qs[id] || [];
  h += '<p class="lead">' + tr("ho.quiz.why") + "</p>";
  h += '<section class="panel"><h3>' + tr("ho.mk.1") + "</h3><p>" + tr("ho.mk.1p") + "</p>" + (httpsUrl(e.text) ? '<a class="tinybtn" href="' + esc(httpsUrl(e.text)) + '" target="_blank" rel="noopener noreferrer">' + icons.ext + " " + tr("ho.mk.open") + "</a>" : "") +
    '<textarea class="bigpaste" id="hTx" lang="de" aria-label="' + tr("pf.s.trans") + '">' + esc(tx) + "</textarea></section>";
  h += '<section class="panel"><h3>' + tr("ho.mk.2") + "</h3><p>" + tr("ho.mk.2p") + '</p><button class="btn block" data-act="hmkcopy" data-id="' + esc(id) + '">' + icons.copy + " " + tr("ho.mk.copy") + "</button>" +
    '<textarea class="bigpaste" id="hJson" placeholder="' + tr("ho.mk.paste") + '" aria-label="' + tr("ho.mk.paste") + '"></textarea><button class="btn ghost block" data-act="hmksave" data-id="' + esc(id) + '">' + tr("ho.mk.check") + "</button></section>";
  h += '<section class="panel"><h3>' + tr("ho.mk.3") + '</h3><div class="pickrow" style="margin-bottom:10px">' + WK.pickBtn("hmktype", "mc", tr("ho.mk.mc"), !mk.tf) + WK.pickBtn("hmktype", "tf", tr("ho.mk.tf"), mk.tf) + "</div>" +
    '<div class="field"><label>' + tr("ho.mk.q") + '</label><input id="mkQ" lang="de" /></div>' +
    (mk.tf ? '<div class="pickrow" style="margin-bottom:10px">' + WK.pickBtn("hmkval", "1", tr("ho.quiz.true"), mk.val) + WK.pickBtn("hmkval", "0", tr("ho.quiz.false"), !mk.val) + "</div>"
      : [0, 1, 2].map(function (n) { return '<div class="field"><label>' + (n ? tr("ho.mk.o", { n: n + 1 }) : tr("ho.mk.o1")) + '</label><input id="mkO' + n + '" lang="de" /></div>'; }).join("")) +
    '<div class="field"><label>' + tr("ho.mk.why") + '</label><input id="mkW" /></div><button class="btn ghost block" data-act="hmkadd" data-id="' + esc(id) + '">' + tr("ho.mk.add") + "</button></section>";
  if (mine.length) h += '<section class="panel"><h3>' + tr("ho.mk.mine") + "</h3>" + mine.map(function (q, i) { return '<div class="wordrow"><span><b>' + esc(q.q) + "</b><small>" + esc(optText(q, q.a)) + '</small></span><button class="tinybtn danger" data-act="hmkdel" data-v="' + i + '" data-id="' + esc(id) + '" aria-label="' + tr("ok.delete") + '">' + icons.trash + "</button></div>"; }).join("") + "</section>";
  return h;
}
function saveTx(id) {
  var i = el("hTx"); if (!i) return "";
  var v = i.value.trim().slice(0, 60000);
  if (v) H().tx[id] = v; else delete H().tx[id];
  keep(id); save();
  return v;
}
// accetta solo domande complete e, se c'è la trascrizione, solo se la citazione ci compare davvero
function readQuiz(raw, tx) {
  var a = raw.indexOf("["), b = raw.lastIndexOf("]"), list, drop = 0;
  try { list = JSON.parse(raw.slice(a, b + 1)); } catch (e) { return null; }
  if (!Array.isArray(list)) return null;
  var hay = WK.fold(tx), out = [];
  list.slice(0, 20).forEach(function (q) {
    if (!q || typeof q.q !== "string" || !q.q.trim()) return;
    var tfq = q.t === "tf" || typeof q.a === "boolean", x = { t: tfq ? "tf" : "mc", k: ["global", "detail", "word"].indexOf(q.k) !== -1 ? q.k : "detail", q: q.q.trim().slice(0, 300), it: String(q.it || "").slice(0, 400), de: String(q.de || "").slice(0, 400) };
    if (tfq) { if (typeof q.a !== "boolean") return; x.a = q.a; }
    else {
      if (!Array.isArray(q.o) || q.o.length < 2 || q.o.length > 5 || !Number.isInteger(q.a) || q.a < 0 || q.a >= q.o.length) return;
      x.o = q.o.map(function (o) { return String(o).slice(0, 200); }); x.a = q.a;
    }
    var ev = WK.fold(q.ev);
    if (hay && (ev.length < 8 || hay.indexOf(ev) === -1)) { drop++; return; }
    x.ev = String(q.ev || "").slice(0, 200);
    out.push(x);
  });
  return { ok: out, drop: drop };
}
WK._readQuiz = readQuiz;
Object.assign(A, {
  hmktype: function (v) { mk.tf = v === "tf"; saveTx(WK.state.r.slice(5)); WK.render(true); },
  hmkval: function (v) { mk.val = v === "1"; var q = el("mkQ").value, w = el("mkW").value; WK.render(true); el("mkQ").value = q; el("mkW").value = w; },
  hmkcopy: function (v, id) {
    var e = get(id), tx = saveTx(id);
    if (tx.length < 200) { WK.toast(tr("ho.mk.need")); el("hTx").focus(); return; }
    var shape = '[\n  {"t":"mc","k":"global","q":"…?","o":["…","…","…"],"a":0,"it":"…","de":"…","ev":"…"},\n  {"t":"tf","k":"detail","q":"….","a":true,"it":"…","de":"…","ev":"…"}\n]';
    WK.copyText(tr("ai.q.prompt", { l: e.level, p: e.podTitle, e: e.title }) + "\n\n" + shape + "\n\n" + tr("ai.q.rules") + "\n\n--- " + tr("ai.q.tx") + " ---\n" + tx);
  },
  hmksave: function (v, id) {
    var tx = saveTx(id), res = readQuiz(el("hJson").value, tx);
    if (tx.length < 200) { WK.toast(tr("ho.mk.need")); return; }
    if (!res || (!res.ok.length && !res.drop)) { WK.toast(tr("ho.mk.bad")); return; }
    var have = H().qs[id] = H().qs[id] || [];
    var add = res.ok.filter(function (q) { return !have.some(function (x) { return x.q === q.q; }); });
    H().qs[id] = have.concat(add); if (!H().qs[id].length) delete H().qs[id];
    save();
    WK.toast([add.length ? tr("ho.mk.saved", { n: add.length }) : "", res.drop ? tr("ho.mk.drop", { n: res.drop }) : ""].filter(Boolean).join(" ") || tr("ho.mk.bad"));
    if (add.length) WK.render(true);
  },
  hmkadd: function (v, id) {
    saveTx(id);
    var q = { t: mk.tf ? "tf" : "mc", k: "detail", q: el("mkQ").value.trim(), it: el("mkW").value.trim(), de: el("mkW").value.trim(), own: 1 };
    if (mk.tf) q.a = mk.val;
    else { q.o = [0, 1, 2].map(function (n) { return el("mkO" + n).value.trim(); }).filter(Boolean); q.a = 0; }
    if (!q.q || (!mk.tf && (q.o.length < 2 || !el("mkO0").value.trim()))) { WK.toast(tr("ho.mk.form")); return; }
    (H().qs[id] = H().qs[id] || []).push(q); save();
    WK.toast(tr("ho.mk.saved", { n: 1 })); WK.render(true);
  },
  hmkdel: function (i, id) { var l = H().qs[id]; l.splice(+i, 1); if (!l.length) delete H().qs[id]; saveTx(id); WK.render(true); }
});

/* ---- podcast e feed ---- */
function viewPods() {
  var h = WK.topbar(tr("ho.pods"), tr("ho.pods.sub")), x = index();
  h += '<div class="setbtns"><button class="btn" data-act="hpodform" data-id="">' + tr("ho.pods.add") + '</button><button class="btn ghost" data-act="hedit" data-id="">' + tr("ho.eps.add") + '</button></div><p class="setnote">' + tr("ho.pods.class") + '</p><div class="exlist">';
  h += x.pods.map(function (p) {
    var n = x.list.filter(function (e) { return e.pod === p.id; }).length;
    return '<button class="exrow" data-act="go" data-v="hoeren/pod/' + esc(p.id) + '">' + coverHtml({ pod: p.id, podTitle: p.title, cats: p.cats }) + '<span class="extxt"><b>' + esc(p.title) + "</b><small>" + esc([p.publisher, p.level, p.hidden ? tr("ho.pods.hidden") : tr("ho.pods.n", { n: n })].filter(Boolean).join(" · ")) + '</small></span><span class="exgo">' + icons.next + "</span></button>";
  }).join("") + "</div>";
  return h;
}
function viewPod(id) {
  var p = index().pod[id];
  if (!p) return viewPods();
  var s = H().items[id] || {}, at = p.own ? s.at : Date.parse((WK.data["hoeren-feed"] || {}).updated || ""), sid = esc(id);
  var h = WK.topbar(p.title, p.publisher || "Podcast");
  h += '<section class="ephead">' + coverHtml({ pod: id, podTitle: p.title, cats: p.cats }) + "<div><p>" + esc(p[WK.i18n.lang] || p.desc || "") + '</p><div class="epmeta">' + pill(esc(p.level || "B2"), "lvl") + (p.cats || []).map(function (c) { return pill(esc(catName(c))); }).join("") + "</div></div></section>";
  if (httpsUrl(p.url)) h += '<a class="rowlink" href="' + esc(httpsUrl(p.url)) + '" target="_blank" rel="noopener noreferrer"><span>' + tr("ho.pods.site") + "</span>" + icons.ext + "</a>";
  h += '<p class="setnote">' + (p.feed ? (at ? tr("ho.pods.feedat", { d: new Date(at).toLocaleString(WK.i18n.locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) : "") : tr("ho.pods.nofeed")) + "</p>";
  if (p.own && s.err) h += '<p class="bkstatus warn">' + tr("ho.pf.cors") + "</p>";
  h += '<div class="setgroup" style="padding:0 13px">' + (p.feed && !p.live ? WK.swRow(tr("ho.pods.auto"), tr("ho.pods.auto.h"), !!p.auto, "hpodset", id + "|auto") : "") + WK.swRow(tr("ho.pods.hide"), tr("ho.pods.hide.h"), !!p.hidden, "hpodset", id + "|hidden") + "</div>";
  h += '<div class="detail-actions">' + (p.own && p.feed ? '<button class="tinybtn" data-act="hrefresh" data-id="' + sid + '">' + tr("ho.pods.refresh") + "</button>" : "") + (p.own ? '<button class="tinybtn" data-act="hpodform" data-id="' + sid + '">' + icons.pencil + " " + tr("ok.edit") + '</button><button class="tinybtn danger" data-act="hpoddel" data-id="' + sid + '">' + icons.trash + " " + tr("ho.pods.del") + "</button>" : "") + "</div>";
  var mine = index().list.filter(function (e) { return e.pod === id; }).sort(byDate), news = index().news.filter(function (e) { return e.pod === id; });
  h += sec(tr("ho.catalog"), null, mine.length ? cards(mine, { slim: true }) : "") + sec(tr("ho.feednew"), null, news.length ? cards(news, { slim: true, feed: true }) : "");
  return h;
}
function field(id, label, val, type, attrs) { return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + (type || "text") + '" value="' + esc(val || "") + '" ' + (attrs || "") + " /></div>"; }
function levelPick(id, val) { return '<div class="field"><label for="' + id + '">' + tr("ho.ef.level") + '</label><select id="' + id + '">' + (val && LEVELS.indexOf(val) === -1 ? [val] : []).concat(LEVELS).map(function (l) { return "<option" + (l === val ? " selected" : "") + ">" + l + "</option>"; }).join("") + "</select></div>"; }
var draftCats = [];
function catPick() {
  return '<div class="field"><label>' + tr("ho.ef.cats") + '</label><div class="pickrow" id="catPick">' + index().cats.map(function (c) { return '<button type="button" class="pick ' + (draftCats.indexOf(c.id) !== -1 ? "on" : "") + '" data-act="hdcat" data-v="' + esc(c.id) + '">' + esc(c.name) + "</button>"; }).join("") +
    '</div><div class="two" style="margin-top:8px"><input id="newCat" placeholder="' + tr("ho.ef.newcat") + '" aria-label="' + tr("ho.ef.newcat") + '" /><button type="button" class="btn ghost" style="flex:0 0 auto" data-act="hnewcat">' + tr("ok.add") + "</button></div></div>";
}
function repaintCats() { var c = el("catPick"); if (c) { var d = document.createElement("div"); d.innerHTML = catPick(); c.innerHTML = d.querySelector("#catPick").innerHTML; } }
A.hdcat = function (v) { var i = draftCats.indexOf(v); if (i === -1) draftCats.push(v); else draftCats.splice(i, 1); repaintCats(); };
A.hnewcat = function () {
  var i = el("newCat"), name = i.value.trim(); if (!name) return;
  var c = index().cats.filter(function (x) { return WK.fold(x.name) === WK.fold(name); })[0];
  if (!c) { c = { id: "own-" + fnv(name.toLowerCase()), name: name }; H().cats.push(c); save(); dirty(); }
  if (draftCats.indexOf(c.id) === -1) draftCats.push(c.id);
  i.value = ""; repaintCats();
};
function podForm(id) {
  var p = id ? H().pods.filter(function (x) { return x.id === id; })[0] : {};
  draftCats = (p.cats || []).slice();
  WK.openSheet(WK.sheetHead(tr(id ? "ho.pf.edit" : "ho.pf.new")) + field("pfFeed", tr("ho.pf.feed"), p.feed, "url", 'placeholder="https://…" inputmode="url"') + field("pfTitle", tr("ho.pf.title"), p.title) + field("pfUrl", tr("ho.pf.url"), p.url, "url", 'placeholder="https://…"') + field("pfCover", tr("ho.pf.cover"), p.cover, "url", 'placeholder="https://…"') + field("pfDesc", tr("ho.ef.desc"), p.desc) + levelPick("pfLevel", p.level || "B2") + catPick() +
    '<div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="hpodsave" data-id="' + esc(id || "") + '">' + tr("ok.save") + "</button></div>");
}
Object.assign(A, {
  hpods: function () { WK.go("hoeren/pods"); },
  hpodform: function (v, id) { podForm(id); },
  hpodset: function (v) { var a = v.split("|"), s = H().podset[a[0]] = H().podset[a[0]] || {}; s[a[1]] = !s[a[1]]; save(); dirty(); if (a[1] === "auto") autoImport(); WK.render(true); },
  hrefresh: function (v, id) {
    var p = H().pods.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    WK.toast(tr("ho.pf.reading"));
    readPod(p).then(function (x) { WK.toast(tr("ho.pf.ok", { n: x.items.length })); }, function () { WK.toast(tr("ho.pf.cors")); }).then(function () { save(); dirty(); autoImport(); WK.render(true); });
  },
  hpoddel: function (v, id) {
    WK.openSheet(WK.sheetHead(tr("ho.pods.del")) + '<p style="margin:0;color:var(--ink-2)">' + tr("ho.pods.del.p") + '</p><div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn dangerbtn" data-act="hpoddel2" data-id="' + esc(id) + '">' + tr("ok.delete") + "</button></div>");
  },
  hpoddel2: function (v, id) {
    var h = H();
    index().list.forEach(function (e) { if (e.pod === id) { if (!h.snap[e.id]) h.snap[e.id] = snapshot(e); if (e.src === "rss") delete h.imp[e.id]; } });
    h.pods = h.pods.filter(function (p) { return p.id !== id; });
    delete h.items[id]; delete h.podset[id];
    save(); dirty(); WK.go("hoeren/pods", { replace: true });
  },
  hpodsave: function (v, id) {
    var h = H(), g = function (x) { return el(x).value.trim(); }, feed = httpsUrl(g("pfFeed")), title = g("pfTitle");
    if (g("pfFeed") && !feed) { WK.toast(tr("ho.ef.https")); return; }
    if (!feed && !title) { WK.toast(tr("ho.pf.need")); return; }
    if (!id && index().pods.some(function (p) { return (feed && bare(p.feed) === bare(feed)) || (title && WK.fold(p.title) === WK.fold(title)); })) { WK.toast(tr("ho.pf.dup")); return; }
    var p = id ? h.pods.filter(function (x) { return x.id === id; })[0] : { id: "p" + Date.now().toString(36) };
    Object.assign(p, { feed: feed, title: title || new URL(feed).hostname, url: httpsUrl(g("pfUrl")), cover: httpsUrl(g("pfCover")), desc: g("pfDesc"), level: g("pfLevel"), cats: draftCats.slice() });
    if (!id) h.pods.push(p);
    save(); dirty(); WK.go("hoeren/pod/" + p.id, { replace: !!id });
    if (!feed) return;
    WK.toast(tr("ho.pf.reading"));
    readPod(p).then(function (x) {
      if (!title && x.title) p.title = x.title;
      ["url", "cover", "desc"].forEach(function (k) { if (!p[k] && x[k]) p[k] = x[k]; });
      WK.toast(tr("ho.pf.ok", { n: x.items.length }));
    }, function () { WK.toast(tr("ho.pf.cors")); }).then(function () { save(); dirty(); WK.softRender(); });
  }
});

/* ---- inserire o modificare un episodio ---- */
function parseDur(s) { s = String(s || "").trim(); if (!s) return 0; if (s.indexOf(":") !== -1) return s.split(":").reduce(function (a, x) { return a * 60 + (parseInt(x, 10) || 0); }, 0); return Math.round(parseFloat(s.replace(",", ".")) * 60) || 0; }
function wordsText(list) { return (list || []).map(function (w) { return (w.articolo ? w.articolo + " " : "") + w.german + " = " + w.italian; }).join("\n"); }
function parseWords(t, old) {
  return t.split("\n").map(function (l) {
    var p = l.split(/\s*=\s*/); if (p.length < 2 || !p[0].trim() || !p[1].trim()) return null;
    var m = /^(der|die|das)\s+(.+)$/i.exec(p[0].trim()), g = m ? m[2] : p[0].trim();
    var same = (old || []).filter(function (w) { return w.german === g && w.italian === p[1].trim(); })[0];
    return same || (m ? { type: "sostantivo", articolo: m[1].toLowerCase(), german: g, italian: p[1].trim() } : { type: "espressione", german: g, italian: p[1].trim() });
  }).filter(Boolean);
}
function epForm(id) {
  var e = id ? get(id) : { cats: [], level: "B1" }, x = index();
  draftCats = (e.cats || []).slice();
  WK.openSheet(WK.sheetHead(tr(id ? "ho.ef.edit" : "ho.ef.new")) + field("efTitle", tr("ho.ef.title"), e.title) +
    '<div class="two"><div class="field"><label for="efPod">' + tr("ho.ef.pod") + '</label><select id="efPod">' + x.pods.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === e.pod ? " selected" : "") + ">" + esc(p.title) + "</option>"; }).join("") + '<option value=""' + (!id || !e.pod ? " selected" : "") + ">" + tr("ho.ef.podnew") + "</option></select></div>" + field("efPodNew", tr("ho.pf.title"), e.pod ? "" : e.podTitle) + "</div>" +
    '<div class="field"><label for="efDesc">' + tr("ho.ef.desc") + '</label><textarea id="efDesc">' + esc(id ? descOf(e) : "") + "</textarea></div>" + catPick() +
    '<div class="two">' + levelPick("efLevel", e.level) + field("efDur", tr("ho.ef.dur"), e.dur ? WK.fmtClock(e.dur) : "") + field("efDate", tr("ho.ef.date"), (e.date || "").slice(0, 10), "date") + "</div>" +
    field("efUrl", tr("ho.ef.url"), e.url, "url", 'placeholder="https://…"') + field("efAudio", tr("ho.ef.audio"), e.audio, "url", 'placeholder="https://….mp3"') + field("efEmbed", tr("ho.ef.embed"), e.embed, "url", 'placeholder="https://…"') + field("efText", tr("ho.ef.text"), e.text, "url", 'placeholder="https://…"') + field("efCover", tr("ho.pf.cover"), e.cover, "url", 'placeholder="https://…"') +
    '<div class="field"><label for="efWords">' + tr("ho.ef.words") + '</label><textarea id="efWords" placeholder="die Raumfahrt = l’astronautica">' + esc(wordsText(e.words)) + "</textarea></div>" + (id && e.src !== "own" ? '<p class="setnote">' + tr("ho.ef.modified") + "</p>" : "") +
    '<div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="hepsave" data-id="' + esc(id || "") + '">' + tr("ok.save") + "</button></div>");
}
A.hedit = function (v, id) { epForm(id); };
A.hepsave = function (v, id) {
  var h = H(), g = function (x) { return el(x).value.trim(); }, old = id ? get(id) : null, bad = false;
  function link(x) { var raw = g(x); if (!raw) return ""; var u = httpsUrl(raw); if (!u) bad = true; return u; }
  var n = { title: g("efTitle"), pod: g("efPod"), desc: g("efDesc"), level: g("efLevel"), dur: parseDur(g("efDur")), date: g("efDate"), cats: draftCats.slice(), url: link("efUrl"), audio: link("efAudio"), embed: link("efEmbed"), text: link("efText"), cover: link("efCover"), words: parseWords(g("efWords"), old && old.words) };
  if (bad) { WK.toast(tr("ho.ef.https")); return; }
  if (!n.title || !(n.url || n.audio || n.embed)) { WK.toast(tr("ho.ef.need")); return; }
  if (n.embed && !embedOf(n.embed)) { WK.toast(tr("ho.ef.badembed")); return; }
  var podName = g("efPodNew");
  if (!n.pod && podName) {
    var known = index().pods.filter(function (p) { return WK.fold(p.title) === WK.fold(podName); })[0];
    if (!known) { known = { id: "p" + Date.now().toString(36), title: podName, level: n.level, cats: n.cats.slice() }; h.pods.push(known); }
    n.pod = known.id;
  }
  if (!id) {
    var all = index().list.concat(index().news), twin = all.filter(function (e) { return (n.audio && bare(e.audio) === bare(n.audio)) || (n.url && bare(e.url) === bare(n.url) && e.title === n.title) || (e.pod === n.pod && WK.fold(e.title) === WK.fold(n.title)); })[0];
    if (twin) { WK.toast(tr("ho.ef.dup")); WK.go("hoeren/ep/" + twin.id); return; }
    n.id = "own:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); n.at = Date.now();
    h.own.push(n); id = n.id;
  } else if (old.src === "own") {
    h.own = h.own.map(function (x) { return x.id === id ? Object.assign({}, x, n) : x; });
  } else {
    // salvo solo i campi davvero cambiati: gli altri continuano a seguire l'originale
    if (old.src === "feed" || old.src === "snap") importEp(id);
    var o = old.orig, ov = {}, base = Object.assign({ cats: (index().pod[o.pod] || {}).cats || [], level: (index().pod[o.pod] || {}).level }, o, { desc: o[WK.i18n.lang] || o.desc || "", date: (o.date || "").slice(0, 10) });
    Object.keys(n).forEach(function (k) {
      var was = base[k] == null ? (Array.isArray(n[k]) ? [] : k === "dur" ? 0 : "") : base[k];
      if (JSON.stringify(was) !== JSON.stringify(n[k])) ov[k] = n[k];
    });
    if (Object.keys(ov).length) h.ov[id] = ov; else delete h.ov[id];
  }
  save(); dirty();
  WK.toast(tr("ho.ef.saved"));
  if (WK.state.r === "ep/" + id) { WK.closeSheet(); WK.render(true); } else WK.go("hoeren/ep/" + id);
};

/* ---------------- ingresso del modulo ---------------- */
WK.views.hoeren = function (r) {
  var p = r.split("/"), id = p.slice(1).join("/");
  if (p[0] === "ep") return viewEp(id);
  if (p[0] === "quiz") return viewQuiz(id);
  if (p[0] === "make") return viewMake(id);
  var wait = WK.need("hoeren") || (WK.data["hoeren-feed"] ? null : WK.need("hoeren-feed"));
  if (wait && !index().list.length) return head(p[0]) + wait;
  return p[0] === "entdecken" ? viewEntdecken() : p[0] === "favoriten" ? viewFavoriten() : p[0] === "gehoert" ? viewGehoert() : p[0] === "wortschatz" ? viewWortschatz() : p[0] === "pods" ? viewPods() : p[0] === "pod" ? viewPod(id) : viewUebersicht();
};
WK.after.hoeren = function () { dragging = false; ui(); refreshFeeds(false); };
WK.leave.hoeren = function (to) {
  delAsk = null; embedOn = null;
  if (el("hTx")) saveTx(WK.state.r.slice(5));
  if (String(to).split("/")[0] !== "hoeren") { H().seen = WK.today(); save(); }
};
["start", "lessico", "uebungen", "ripasso", "quiz", "grammatik", "progressi", "sammlung", "einstellungen", "lesen", "schreiben", "sprechen"].forEach(function (tab) {
  var prev = WK.after[tab];
  WK.after[tab] = function (r) { if (prev) prev(r); ui(); };
});
WK.hoerenUi = ui;
WK.badge.hoeren = function () { return freshNews().length; };
// le proposte per Start: prima le novità, poi gli altri episodi non ancora ascoltati che si sentono dentro l'app
WK.pick.hoeren = function () {
  var x = index(), seen = {};
  return freshNews().concat(x.list, x.news).filter(function (e) {
    return !seen[e.id] && (seen[e.id] = 1) && statusOf(e.id) !== "heard" && F.levelIn(e.level, F.GOAL) && (e.audio || embedOf(e.url));
  }).slice(0, 12).map(function (e) { return { title: e.title, sub: [e.podTitle, fmtDur(e.dur)].filter(Boolean).join(" · "), v: "hoeren/ep/" + e.id }; });
};
WK.home.hoeren = function () {
  var e = resumable()[0], p = e && H().pos[e.id];
  return e ? { title: e.title, at: p.at || 0, v: "hoeren/ep/" + e.id } : null;
};
WK._hoeren = { index: index, get: get, pctOf: pctOf, addRange: addRange, parseFeed: parseFeed, embedOf: embedOf, P: P, dirty: dirty };

Promise.all([WK.loadData("hoeren"), WK.loadData("hoeren-feed")]).then(function () { dirty(); autoImport(); WK.softRender(); });
});
