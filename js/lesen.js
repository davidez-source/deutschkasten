/* =================================================================
   Lesen — titoli e link ad articoli nuovi.
   data/lesen.json = fonti · data/lesen-feed.json = ultimi titoli (GitHub Action)
   L'articolo si legge sempre sul sito che lo ha pubblicato: qui niente copie.
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store, A = WK.ACTIONS;
var TABS = ["new", "fav", "read", "own"], f = { cat: "", level: "" }, limit = 20, delAsk = null;

WK.normalize.lesen = function () {
  var s = store.lesen = store.lesen && typeof store.lesen === "object" ? store.lesen : {};
  ["read", "fav", "snap", "off"].forEach(function (k) { if (!s[k] || typeof s[k] !== "object") s[k] = {}; });
  if (!Array.isArray(s.own)) s.own = [];
  if (!s.seen) s.seen = WK.addDays(WK.today(), -1);
};
WK.normalize.lesen();
WK.merge.lesen = function (a, b) {
  var out = Object.assign({}, b, a);
  ["read", "fav", "snap", "off"].forEach(function (k) { out[k] = Object.assign({}, b[k], a[k]); });
  out.own = (a.own || []).slice();
  (b.own || []).forEach(function (x) { if (!out.own.some(function (y) { return y.url === x.url; })) out.own.push(x); });
  return out;
};
function S() { return store.lesen; }
function save() { WK.save("lesen"); }
function sources() { return (WK.data.lesen || {}).sources || []; }

// la fonte dà il tema di base; parole chiave nel titolo o nell'indirizzo ne aggiungono altri
var SPACE = /\b(Weltraum|Raumfahrt|Raumsonde|Raumstation|Raumschiff|Astronom\w*|Astronaut\w*|Teleskop\w*|Galaxi\w*|NASA|ESA|SpaceX|Mond\w*|Supermond|Mars|Jupiter|Saturn|Venus|Planet\w*|Exoplanet\w*|Komet\w*|Asteroid\w*|Meteor\w*|Schwarze[sn]? Loch|Urknall)\b/;
var TECH = /\b(KI|Künstliche[nr]? Intelligenz|ChatGPT|Chatbot\w*|Roboter\w*|Software|Smartphone\w*|Quantencomputer\w*)\b|\bKI-/;
function catsOf(a, src) {
  var c = [src.cat];
  if (SPACE.test(a.title) || /\/(weltraum|astronomie|raumfahrt)\//.test(a.url)) c.unshift("weltraum");
  if (TECH.test(a.title)) c.push("technologie");
  return c.filter(function (x, i) { return x && c.indexOf(x) === i; });
}
var DEF = { weltraum: "Weltraum", technologie: "Technologie & KI", nachrichten: "Nachrichten", wissenschaft: "Wissenschaft" };

function feedItems() {
  var feeds = (WK.data["lesen-feed"] || {}).feeds || {}, out = [];
  sources().forEach(function (src) {
    if (S().off[src.id]) return;
    (feeds[src.id] || []).forEach(function (a) { out.push(Object.assign({ srcId: src.id, src: src.title, level: src.level, cats: catsOf(a, src) }, a)); });
  });
  return out.sort(function (x, y) { return x.date < y.date ? 1 : -1; });
}
function ownItems() { return S().own.map(function (o) { return Object.assign({ src: tr("le.own.t"), own: true, cats: [], level: "", teaser: o.note }, o); }); }
function get(id) {
  var a = ownItems().concat(feedItems()).filter(function (x) { return x.id === id; })[0];
  return a || (S().snap[id] ? Object.assign({ cats: [] }, S().snap[id]) : null);
}
// i feed tengono solo gli ultimi titoli: di ciò che salvi o apri conservo la scheda
function keep(id) {
  var a = get(id), s = S();
  if (!a || a.own || s.snap[id]) return;
  s.snap[id] = { id: id, srcId: a.srcId, src: a.src, title: a.title, url: a.url, teaser: a.teaser, date: a.date, level: a.level, cats: a.cats };
  var old = Object.keys(s.snap);
  if (old.length > 400) old.filter(function (k) { return !s.fav[k]; }).sort(function (x, y) { return (s.read[x] || 0) - (s.read[y] || 0); }).slice(0, old.length - 400).forEach(function (k) { delete s.snap[k]; });
}
function markRead(id) { keep(id); S().read[id] = Date.now(); save(); }
function isNew(a) { return !S().read[a.id] && a.date > S().seen; }

function card(a) {
  var s = S(), read = !!s.read[a.id], fav = !!s.fav[a.id], id = esc(a.id), url = WK.httpsUrl(a.url);
  var h = '<article class="artcard' + (read ? " isread" : "") + '"><a class="artmain" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" data-read="' + id + '" lang="de">' +
    '<span class="artsrc">' + esc(a.src || "") + (a.level ? ' <span class="pill lvl">' + esc(a.level) + "</span>" : "") + (read ? ' <span class="pill ok">✓ ' + tr("le.isread") + "</span>" : isNew(a) ? ' <span class="pill new">' + tr("le.isnew") + "</span>" : "") + "</span>" +
    "<b>" + esc(a.title) + "</b>" + (a.teaser ? '<span class="arttxt">' + esc(a.teaser) + "</span>" : "") +
    "<small>" + esc(WK.fmtDate(a.date)) + " " + icons.ext + "</small></a>";
  h += '<div class="arttools">' + (a.own ? "" : '<button class="tinybtn ' + (fav ? "on" : "") + '" aria-pressed="' + fav + '" data-act="lfav" data-id="' + id + '" aria-label="' + tr(fav ? "le.unfav" : "le.markfav") + '">' + icons.mark + "</button>") +
    '<button class="tinybtn" data-act="lread" data-id="' + id + '" aria-label="' + tr(read ? "le.unread" : "le.markread") + '">' + icons.check + "</button>" +
    '<button class="tinybtn" data-act="lword" data-id="' + id + '">' + tr("ho.word") + "</button>" +
    (a.own ? '<button class="tinybtn danger" data-act="ldel" data-id="' + id + '">' + icons.trash + " " + (delAsk === a.id ? tr("pf.d.delq") : "") + "</button>" : "") + "</div>";
  return h + "</article>";
}

function words() { return WK.allItems().filter(function (i) { return (i.srcs || []).some(function (x) { return x.k === "lesen"; }); }); }
function statsHtml() {
  var r = S().read, k = Object.keys(r), week = Date.now() - 7 * 864e5;
  return '<div class="statgrid">' + WK.statBox(k.length, tr("le.st.read"), "lesen/read") + WK.statBox(k.filter(function (x) { return r[x] > week; }).length, tr("le.st.week")) + WK.statBox(words().length, tr("le.st.words")) + "</div>";
}
WK.stats.push(function () { return '<h2 class="section-h">Lesen</h2>' + statsHtml(); });

WK.views.lesen = function (r) {
  var tab = TABS.indexOf(r) !== -1 ? r : "new", s = S();
  var h = WK.topbar("Lesen", tr("le.sub"), { back: false });
  h += '<div class="chiprow subnav" role="tablist">' + TABS.map(function (t) {
    return '<button class="chip ' + (t === tab ? "on" : "") + '" role="tab" aria-selected="' + (t === tab) + '" data-act="lsub" data-v="' + t + '">' + tr("le." + t) + "</button>";
  }).join("") + "</div>";
  if (tab === "own") h += '<button class="btn block" style="margin-top:14px" data-act="lform">' + tr("le.addown") + "</button>";
  var wait = tab === "own" ? null : WK.need("lesen") || WK.need("lesen-feed");
  if (wait && tab === "new") return h + wait;

  var list;
  if (tab === "own") list = ownItems().reverse();
  else if (tab === "new") list = feedItems().filter(function (a) { return !s.read[a.id]; });
  else list = Object.keys(s[tab]).sort(function (x, y) { return s[tab][y] - s[tab][x]; }).map(get).filter(Boolean);

  if (tab === "new") {
    var cats = Object.keys(DEF), names = (WK.data.hoeren || {}).categories || [];
    h += '<div class="chiprow" role="group"><button class="chip ' + (!f.cat ? "on" : "") + '" data-act="lcat" data-v="">' + tr("le.anycat") + "</button>" + cats.map(function (c) {
      var n = names.filter(function (x) { return x.id === c; })[0];
      return '<button class="chip ' + (f.cat === c ? "on" : "") + '" data-act="lcat" data-v="' + c + '">' + esc(n ? n.name : DEF[c]) + "</button>";
    }).join("") + '</div><div class="chiprow" role="group">' + ["", "B1", "B2", "C1"].map(function (l) {
      return '<button class="chip ' + (f.level === l ? "on" : "") + '" data-act="llev" data-v="' + l + '">' + (l || tr("le.anylev")) + "</button>";
    }).join("") + "</div>";
    list = list.filter(function (a) { return (!f.cat || a.cats.indexOf(f.cat) !== -1) && (!f.level || a.level === f.level); });
  }
  var upd = (WK.data["lesen-feed"] || {}).updated;
  h += '<div class="resultline"><span>' + tr("le.n", { n: list.length }) + "</span>" + (tab === "new" && upd ? "<span>" + tr("le.upd", { d: new Date(upd).toLocaleString(WK.i18n.locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) + "</span>" : "") + "</div>";
  h += list.length ? '<div class="artlist">' + list.slice(0, limit).map(card).join("") + "</div>" + (list.length > limit ? '<button class="btn ghost block" style="margin-top:12px" data-act="lmore">' + tr("le.more") + "</button>" : "") : '<div class="empty"><p>' + tr("le.none." + tab) + "</p></div>";
  if (tab === "new") {
    h += '<section class="panel"><h3>' + tr("le.how") + "</h3><p>" + tr("le.how.p") + '</p></section><h2 class="section-h">' + tr("le.src") + '</h2><p class="setnote">' + tr("le.srcoff") + '</p><div class="exlist">' + sources().map(function (x) {
      var on = !s.off[x.id];
      return '<div class="srcrow' + (on ? "" : " off") + '"><button class="srcbtn" role="switch" aria-checked="' + on + '" data-act="lsrc" data-v="' + esc(x.id) + '"><b>' + esc(x.title) + ' <span class="pill lvl">' + esc(x.level) + "</span></b><small>" + esc(x[WK.i18n.lang] || "") + '</small></button><a class="iconbtn round" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(x.title) + '">' + icons.ext + "</a></div>";
    }).join("") + '</div><p class="setnote">' + tr("le.nocopy") + "</p>";
  }
  return h;
};
WK.leave.lesen = function (to) {
  delAsk = null; limit = 20;
  if (String(to).split("/")[0] !== "lesen") { S().seen = new Date().toISOString().slice(0, 16) + "Z"; save(); }
};

// aprire un articolo lo segna come letto; il link resta un link normale
["click", "auxclick"].forEach(function (ev) {
  document.addEventListener(ev, function (e) {
    var a = e.target.closest && e.target.closest("a[data-read]");
    if (!a || (ev === "auxclick" && e.button !== 1)) return;
    markRead(a.getAttribute("data-read"));
    setTimeout(function () { WK.softRender(); }, 400);
  });
});
function field(id, label, val, type) { return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + (type || "text") + '" value="' + esc(val || "") + '" /></div>'; }
Object.assign(A, {
  lsub: function (t) { WK.go(t === "new" ? "lesen" : "lesen/" + t, { replace: true }); },
  lcat: function (v) { f.cat = v; limit = 20; WK.render(true); },
  llev: function (v) { f.level = v; limit = 20; WK.render(true); },
  lmore: function () { limit += 20; WK.render(true); },
  lsrc: function (v) { if (S().off[v]) delete S().off[v]; else S().off[v] = 1; save(); WK.render(true); },
  lfav: function (v, id) { if (S().fav[id]) delete S().fav[id]; else { keep(id); S().fav[id] = Date.now(); } save(); WK.render(true); },
  lread: function (v, id) { if (S().read[id]) { delete S().read[id]; save(); } else markRead(id); WK.render(true); },
  lword: function (v, id) { var a = get(id); if (a) { keep(id); save(); WK.openForm({ srcs: [{ k: "lesen", url: WK.httpsUrl(a.url), title: a.title, pod: a.own ? "" : a.src }] }); } },
  lform: function () {
    WK.openSheet(WK.sheetHead(tr("le.addown").replace(/^\+ /, "")) + field("loUrl", tr("le.own.url"), "", "url") + field("loTitle", tr("le.own.title")) + field("loNote", tr("le.own.note")) +
      '<div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="lsave">' + tr("ok.save") + "</button></div>");
  },
  lsave: function () {
    var url = WK.httpsUrl(WK.el("loUrl").value), t = WK.el("loTitle").value.trim();
    if (!url) { WK.toast(tr("le.badurl")); return; }
    if (!t) { WK.toast(tr("le.needt")); return; }
    if (S().own.some(function (o) { return o.url === url; })) { WK.toast(tr("le.dup")); return; }
    S().own.push({ id: "own:" + Date.now().toString(36), title: t, url: url, note: WK.el("loNote").value.trim(), date: new Date().toISOString().slice(0, 16) + "Z" });
    save(); WK.closeSheet(); WK.render(true);
  },
  ldel: function (v, id) { if (delAsk !== id) delAsk = id; else { S().own = S().own.filter(function (o) { return o.id !== id; }); delete S().read[id]; delAsk = null; save(); } WK.render(true); }
});

function fresh() { return feedItems().filter(isNew); }
WK.badge.lesen = function () { return fresh().length; };
WK.home.lesen = function () {
  var n = fresh(), un = feedItems().filter(function (a) { return !S().read[a.id]; });
  // prima un articolo adatto al B1 degli ultimi giorni, poi spazio e scienza, poi il resto
  var soon = WK.addDays(WK.today(), -4), top = un.filter(function (a) { return a.level === "B1" && a.date > soon; })[0] || un.filter(function (a) { return a.cats[0] === "weltraum" || a.cats[0] === "wissenschaft"; })[0] || un[0];
  return { badge: n.length ? tr("home.badge", { n: n.length > 20 ? "20+" : n.length }) : "", item: top ? { label: tr("home.newone"), title: top.title, sub: [top.src, top.level].join(" · "), url: WK.httpsUrl(top.url), id: top.id } : null };
};
Promise.all([WK.loadData("lesen"), WK.loadData("lesen-feed")]).then(function () { WK.softRender(); });
});
