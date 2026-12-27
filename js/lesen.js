/* =================================================================
   Lesen — titoli e link ad articoli nuovi.
   data/lesen.json = fonti · data/lesen-feed.json = ultimi titoli (GitHub Action)
   L'articolo si legge sempre sul sito che lo ha pubblicato: qui niente copie.
   Il lettore mostra la pagina originale dentro una cornice con la barra della raccolta;
   se un sito non lo permette (frame assente nella fonte) si apre fuori e la barra resta qui.
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store, A = WK.ACTIONS;
var F = WK.filter, TABS = ["new", "fav", "read", "own"], f = { cats: [], level: F.GOAL, open: false }, limit = 20, delAsk = null;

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

// la fonte dà il tema di base; parole chiave nel titolo o nell'indirizzo ne aggiungono altri.
// "*" = anche con altre lettere dopo (Klima* trova Klimawandel); senza asterisco la parola deve finire lì
var RULES = [
  ["weltraum", "Weltraum* Weltall* All Raumfahrt* Raumsonde* Raumstation* Raumschiff* Astronom* Astronaut* Teleskop* Galaxi* NASA ESA SpaceX Mond Mondes Mondlandung Mondfinsternis Vollmond* Voll-Mond* Supermond* Mars Jupiter Saturn Venus Pluto Planet* Sonnensystem* Exoplanet* Komet* Asteroid* Meteor* Satellit* Sternenhimmel* Urknall*", /\/(weltraum|astronomie|raumfahrt)\//],
  ["technologie", "KI KI-* Künstliche* ChatGPT* Chatbot* Roboter* Software* Smartphone* Handy* Quantencomputer* WhatsApp* TikTok* Internet* Digital* Cyber* App Apps Tesla* Elektrogerät* Computer*", /\/(digital|technologie|technik)\//],
  ["gesundheit", "Gesund* gesund* Krank* krank* Medizin* Arzt* Ärzt* Virus Viren Corona* Grippe* Impf* Krebs* Schlaf* Ernähr* Essstörung* überfressen Herz* Diabetes Psych* Stress* Ebola* Demenz* Nervensystem* Fluorid* Long Schmerz* Körper* Mobbing", /\/(gesundheit|medizin|ernaehrung|psychologie-hirnforschung)\//],
  ["natur", "Klima* Natur* Umwelt* Tier Tiere Tieren Tierarten Vogel* Vögel* Wald Wälder* Meer Meere* Ozean* Insekt* Biene* Wolf Wölfe* Hund Hunde* Katze* Pflanze* Unwetter* Hitze* Sturm* Hochwasser* Wetter* Fisch* Falter* Monarchfalter* Artenschutz* Artensterben Wasserkreislauf Luft Nachhaltig* Frühling* blüht Hopfen", /\/(klima|umwelt|natur|tiere|biologie)\//],
  ["sport", "Sport* Sportler* Para-Sport* Fußball* Olymp* WM Bundesliga* Spieler* Turnier* Handball* Tennis* Skisprin*", /\/sport\//],
  ["politik", "Politik* Regierung* Wahl Wahlen Wahlkampf* Bundestag* Kanzler* Bundeskanzler* Präsident* Minister* Partei* Krieg* Weltkrieg* Waffen* Militär* Demokratie* Grundgesetz* Gesetz* Gericht* EU EU-* Nato* Steinmeier* Merz* Trump* Putin* Protest* Sanktion* Recht Rechte Frauenrecht* Kinderrecht* Geschichte* DDR Mauerfall* Luther Parks Ukraine* Russland* Iran* Israel*", /\/(politik|geschichte)\//],
  ["kultur", "Kultur* Film* Kino* Musik* Buch Bücher* Theater* Museum* Kunst* Schauspieler* Sänger* Weihnacht* Christkind* Tradition* Harry-Potter* Ostern* Philosoph* Literatur* Feuerzangenbowle* Döner* Comic* Religion* Papst*", /\/(kultur|kolumne)\//],
  ["alltag", "Arbeit* arbeiten Schule* Schüler* Wohnung* Miete* Famili* Mama Papa Kinder* Eltern* Geld* Preis* Lohn* Reise* Bahn* Urlaub* Essen Kochen Einkauf* Homeoffice* Hausaufgabe* Expats* Tempolimit* Geschenk* Freund* Schnäppchen* Streik* Auto* Tesla-Auto*", null]
].map(function (r) {
  var L = "A-Za-zÄÖÜäöüß";
  return { id: r[0], url: r[2], re: new RegExp("(^|[^" + L + "])(" + r[1].split(" ").map(function (w) { return w.slice(-1) === "*" ? w.slice(0, -1) : w + "(?![" + L + "])"; }).join("|") + ")") };
});
function catsOf(a, src) {
  var c = (a.cats || [src.cat]).slice();
  if (!a.cats) RULES.forEach(function (r) { if (r.re.test(a.title) || (r.url && r.url.test(a.url))) c.push(r.id); });
  return c.filter(function (x, i) { return x && c.indexOf(x) === i; });
}

function feedItems() {
  var feeds = (WK.data["lesen-feed"] || {}).feeds || {}, out = [];
  sources().forEach(function (src) {
    if (S().off[src.id]) return;
    (src.items || feeds[src.id] || []).forEach(function (a) { out.push(Object.assign({}, a, { srcId: src.id, src: src.title, level: a.level || src.level, frame: !!src.frame, date: a.date || "", cats: catsOf(a, src) })); });
  });
  return out.sort(function (x, y) { return x.date < y.date ? 1 : x.date > y.date ? -1 : 0; });
}
// a turno, uno per fonte; from: da quale punto parte ogni fonte
function rounds(list, from) {
  var by = {}, out = [];
  list.forEach(function (a) { (by[a.srcId] = by[a.srcId] || []).push(a); });
  var ks = Object.keys(by);
  ks.forEach(function (k) { var l = by[k], s = from % l.length; by[k] = l.slice(s).concat(l.slice(0, s)); });
  while (out.length < list.length) ks.forEach(function (k) { if (by[k].length) out.push(by[k].shift()); });
  return out;
}
// le letture senza data (lessici, schede) stanno in mezzo alle notizie: una ogni tre, ogni giorno da un punto diverso
function mix(list) {
  var dated = [], out = [], days = {}, day = Math.floor(Date.parse(WK.today()) / 864e5);
  var turn = rounds(list.filter(function (a) { return !a.date; }), day * 3);
  // dentro la stessa giornata le fonti si alternano, così una sola non riempie lo schermo
  list.forEach(function (a) { if (a.date) { var d = a.date.slice(0, 10); (days[d] = days[d] || []).push(a); } });
  Object.keys(days).sort().reverse().forEach(function (d) { dated = dated.concat(rounds(days[d], 0)); });
  dated.forEach(function (a, i) { out.push(a); if (i % 3 === 2 && turn.length) out.push(turn.shift()); });
  return out.concat(turn);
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
function isNew(a) { return !S().read[a.id] && !!a.date && a.date > S().seen; }

function card(a) {
  var s = S(), read = !!s.read[a.id], fav = !!s.fav[a.id], id = esc(a.id), url = WK.httpsUrl(a.url);
  var h = '<article class="artcard' + (read ? " isread" : "") + '"><a class="artmain" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" data-read="' + id + '" data-reader="1" lang="de">' +
    '<span class="artsrc">' + esc(a.src || "") + (a.level ? ' <span class="pill lvl">' + esc(a.level) + "</span>" : "") + (read ? ' <span class="pill ok">✓ ' + tr("le.isread") + "</span>" : isNew(a) ? ' <span class="pill new">' + tr("le.isnew") + "</span>" : "") + "</span>" +
    "<b>" + esc(a.title) + "</b>" + (a.teaser ? '<span class="arttxt">' + esc(a.teaser) + "</span>" : "") +
    (a.date ? "<small>" + esc(WK.fmtDate(a.date)) + "</small>" : "") + "</a>";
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

/* ---------------- lettore: l'articolo originale dentro la cornice dell'app ---------------- */
var rd = null;    // { id, loads }
function srcOf(a) { return { k: "lesen", url: WK.httpsUrl(a.url), title: a.title, pod: a.own ? "" : a.src }; }
function readerOn() { return WK.state.tab === "lesen" && !!WK.el("reader") && WK.state.r === "read/" + WK.el("reader").getAttribute("data-id"); }
WK.still.push(readerOn);          // ridisegnare ricaricherebbe la pagina e perderebbe il segno
WK.busy.push(readerOn);
function favBtn(id) { var fav = !!S().fav[id]; return '<button class="iconbtn round' + (fav ? " on" : "") + '" id="rdFav" aria-pressed="' + fav + '" data-act="lrfav" data-id="' + esc(id) + '" aria-label="' + tr(fav ? "le.unfav" : "le.markfav") + '">' + icons.mark + "</button>"; }
function viewReader(id) {
  var a = get(id), wait = WK.need("lesen") || WK.need("lesen-feed");
  if (!a) return WK.topbar("Lesen", "") + (wait || '<div class="empty"><p>' + tr("rd.gone") + "</p></div>");
  var url = esc(WK.httpsUrl(a.url)), open = '" href="' + url + '" target="_blank" rel="noopener noreferrer" data-out="1"';
  rd = { id: id, loads: 0 };
  var h = '<div class="reader" id="reader" data-id="' + esc(id) + '"><header class="rdhead"><button class="iconbtn round" data-act="lrback" aria-label="' + tr("ok.back") + '">' + icons.back + '</button><div class="rdt"><b lang="de">' + esc(a.title) + "</b><small>" + esc([a.src, a.level].filter(Boolean).join(" · ")) + "</small></div>" +
    (a.own ? "" : favBtn(id)) + '<a class="iconbtn round' + open + ' aria-label="' + tr("rd.browser") + '">' + icons.ext + "</a></header>";
  if (a.frame && navigator.onLine) {
    h += '<div class="rdbody"><p class="rdwait">' + tr("rd.wait") + '</p><iframe id="rdFrame" src="' + url + '" title="' + esc(a.title) + '" lang="de" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms" referrerpolicy="no-referrer"></iframe></div>';
  } else {
    h += '<div class="rdbody rdout"><div class="rdcard"><span class="artsrc">' + esc(a.src || "") + (a.level ? ' <span class="pill lvl">' + esc(a.level) + "</span>" : "") + '</span><h2 lang="de">' + esc(a.title) + "</h2>" + (a.teaser ? '<p lang="de">' + esc(a.teaser) + "</p>" : "") +
      (navigator.onLine ? '<a class="btn block' + open + ">" + tr("rd.open") + " " + icons.ext + '</a><p class="setnote">' + tr("rd.blocked") + '</p><ol class="rdsteps"><li>' + tr("rd.1") + "</li><li>" + tr("rd.2") + "</li><li>" + tr("rd.3") + "</li></ol>" : '<p class="bkstatus warn">' + tr("rd.offline") + "</p>") + "</div></div>";
  }
  return h + WK.capBar(srcOf(a)) + "</div>";
}
WK.after.lesen = function (r) {
  if (r.indexOf("read/") !== 0 || !rd) return;
  var fr = WK.el("rdFrame"), id = r.slice(5);
  if (!fr) return;                // aperto fuori: diventa letto quando tocchi "Leggi l'articolo"
  if (!S().read[id]) markRead(id);
  fr.addEventListener("load", function () { if (rd) rd.loads++; });
};
// tornando dall'articolo aperto fuori, la barra della raccolta si fa notare
var wentOut = false;
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a[data-out]") && rd) { wentOut = true; if (!S().read[rd.id]) markRead(rd.id); } });
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "visible" || !wentOut || !readerOn()) return;
  wentOut = false;
  var b = WK.$(".reader .capbar");
  if (b) { b.classList.remove("hot"); void b.offsetWidth; b.classList.add("hot"); }
});

WK.views.lesen = function (r) {
  if (r.indexOf("read/") === 0) return viewReader(r.slice(5));
  var tab = TABS.indexOf(r) !== -1 ? r : "new", s = S();
  var h = WK.topbar("Lesen", tr("le.sub"), { back: false });
  h += WK.subTabs(TABS.map(function (t) { return [t, tr("le." + t)]; }), tab, "lsub");
  if (tab === "own") h += '<button class="btn block" style="margin-top:14px" data-act="lform">' + tr("le.addown") + "</button>";
  var wait = tab === "own" ? null : WK.need("lesen") || WK.need("lesen-feed");
  if (wait && tab === "new") return h + wait;

  var list, unread = 0, none = '<div class="empty"><p>' + tr("le.none." + tab) + "</p></div>";
  if (tab === "own") list = ownItems().reverse();
  else if (tab === "new") {
    var all = feedItems(), names = (WK.data.hoeren || {}).categories || [];
    // solo i temi che hanno davvero articoli, nell'ordine comune alle due sezioni
    var cats = names.filter(function (c) { return f.cats.indexOf(c.id) !== -1 || all.some(function (a) { return a.cats.indexOf(c.id) !== -1; }); }).map(function (c) { return { id: c.id, name: c.short || c.name }; });
    list = all.filter(function (a) { return !s.read[a.id]; });
    unread = list.length;
    list = mix(list.filter(function (a) { return F.levelIn(a.level, f.level) && (!f.cats.length || f.cats.some(function (c) { return a.cats.indexOf(c) !== -1; })); }));
    h += '<div class="filters">' + F.levelBar("llev", f.level) + F.chips(cats, f.cats, { act: "lcat", more: "lcats", open: f.open, label: tr("fl.theme") }) + "</div>";
    if (unread) none = '<div class="empty"><strong>' + tr("fl.none.le") + "</strong><p>" + tr("fl.none.p") + "</p>" + (f.cats.length || f.level !== F.GOAL ? '<button class="btn" data-act="lreset">' + tr("fl.reset") + "</button>" : '<button class="btn ghost" data-act="llev" data-v="">' + tr("fl.showall") + "</button>") + "</div>";
  } else list = Object.keys(s[tab]).sort(function (x, y) { return s[tab][y] - s[tab][x]; }).map(get).filter(Boolean);

  h += '<div class="resultline" aria-live="polite"><span>' + tr("le.n", { n: list.length }) + (tab === "new" ? " · " + F.levelText(f.level) : "") + "</span></div>";
  h += list.length ? '<div class="artlist">' + list.slice(0, limit).map(card).join("") + "</div>" + (list.length > limit ? '<button class="btn ghost block" style="margin-top:12px" data-act="lmore">' + tr("le.more") + "</button>" : "") : none;
  if (tab === "new") {
    var upd = (WK.data["lesen-feed"] || {}).updated;
    h += '<section class="panel"><h3>' + tr("le.how") + "</h3><p>" + tr("le.how.p") + '</p></section><h2 class="section-h">' + tr("le.src") + '</h2><p class="setnote">' + tr("le.srcoff") + (upd ? " " + tr("le.upd", { d: new Date(upd).toLocaleString(WK.i18n.locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) + "." : "") + '</p><div class="exlist">' + sources().map(function (x) {
      var on = !s.off[x.id];
      return '<div class="srcrow' + (on ? "" : " off") + '"><button class="srcbtn" role="switch" aria-checked="' + on + '" data-act="lsrc" data-v="' + esc(x.id) + '"><b>' + esc(x.title) + ' <span class="pill lvl">' + esc(x.level) + "</span></b><small>" + esc(x[WK.i18n.lang] || "") + '</small></button><a class="iconbtn round" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(x.title) + '">' + icons.ext + "</a></div>";
    }).join("") + '</div><p class="setnote">' + tr("le.nocopy") + "</p>";
  }
  return h;
};
WK.leave.lesen = function (to) {
  delAsk = null; rd = null;
  if (WK.state.r.indexOf("read/") !== 0 && String(to).indexOf("lesen/read/") !== 0) limit = 20;
  if (String(to).split("/")[0] !== "lesen") { S().seen = new Date().toISOString().slice(0, 16) + "Z"; save(); }
};

// un tocco apre il lettore; con Ctrl, Cmd o il tasto centrale il link resta un link normale
["click", "auxclick"].forEach(function (ev) {
  document.addEventListener(ev, function (e) {
    var a = e.target.closest && e.target.closest("a[data-read]");
    if (!a || (ev === "auxclick" && e.button !== 1)) return;
    if (ev === "click" && a.hasAttribute("data-reader") && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); keep(a.getAttribute("data-read")); save(); WK.go("lesen/read/" + a.getAttribute("data-read")); return; }
    markRead(a.getAttribute("data-read"));
    setTimeout(function () { WK.softRender(); }, 400);
  });
});
function field(id, label, val, type) { return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + (type || "text") + '" value="' + esc(val || "") + '" /></div>'; }
Object.assign(A, {
  lsub: function (t) { WK.go(t === "new" ? "lesen" : "lesen/" + t, { replace: true }); },
  lcat: function (v) { F.toggle(f.cats, v); limit = 20; F.redraw("lcat", v); },
  llev: function (v) { f.level = v; limit = 20; F.redraw("llev", v); },
  lcats: function () { f.open = !f.open; F.redraw("lcats"); },
  lreset: function () { f.cats = []; f.level = F.GOAL; limit = 20; WK.render(true); },
  // dentro la cornice ogni pagina visitata entra nella cronologia: in quel caso torno direttamente all'elenco
  lrback: function () { if (rd && rd.loads > 1) WK.go("lesen", { replace: true }); else WK.back(); },
  lrfav: function (v, id) { A.lfav(v, id); var b = WK.el("rdFav"); if (b) b.outerHTML = favBtn(id); },
  lmore: function () { limit += 20; WK.render(true); },
  lsrc: function (v) { if (S().off[v]) delete S().off[v]; else S().off[v] = 1; save(); WK.render(true); },
  lfav: function (v, id) { if (S().fav[id]) delete S().fav[id]; else { keep(id); S().fav[id] = Date.now(); } save(); WK.render(true); },
  lread: function (v, id) { if (S().read[id]) { delete S().read[id]; save(); } else markRead(id); WK.render(true); },
  lword: function (v, id) { var a = get(id); if (a) { keep(id); save(); WK.openForm({ srcs: [srcOf(a)] }); } },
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

// le proposte per Start: gli articoli non letti, nell'ordine dell'elenco
WK.pick.lesen = function () {
  return mix(feedItems().filter(function (a) { return !S().read[a.id] && F.levelIn(a.level, F.GOAL); })).slice(0, 12).map(function (a) { return { title: a.title, sub: a.src, v: "lesen/read/" + a.id }; });
};
// il numero su Start conta solo le novità adatte al livello obiettivo
WK.badge.lesen = function () { return feedItems().filter(function (a) { return isNew(a) && F.levelIn(a.level, F.GOAL); }).length; };
Promise.all([WK.loadData("lesen"), WK.loadData("lesen-feed"), WK.loadData("hoeren")]).then(function () { WK.softRender(); });
});
