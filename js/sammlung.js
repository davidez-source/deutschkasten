/* =================================================================
   Raccolta — parole e frasi grezze, copiate leggendo o ascoltando.
   Restano qui in attesa: "Copia per l'IA" prepara la richiesta completa,
   l'IA restituisce un file con tutte le specifiche e l'app lo importa.
   Le parole che ci sono già (js/doppelt.js) vengono fermate tre volte: quando
   le raccogli, nella richiesta per l'IA e nell'anteprima dell'importazione.
   Dati: dk_raccolta = { n, list: [{ id, t, at, keep, src: { k, url, title, pod, ep, t } }] }
         keep = c'era già, ma la vuoi lo stesso
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store, el = WK.el, A = WK.ACTIONS;
var MAXLEN = 1500, delAsk = null, held = null, pv = null;   // held: parola fermata perché c'è già; pv: { list: [{ d, twin, act }], drop }, act = add | skip | merge

WK.normalize.raccolta = function () {
  var s = store.raccolta = store.raccolta && typeof store.raccolta === "object" ? store.raccolta : {};
  if (!Array.isArray(s.list)) s.list = [];
  s.list = s.list.filter(function (x) { return x && typeof x.t === "string"; });
  s.n = s.list.reduce(function (m, x) { return Math.max(m, x.id || 0); }, s.n || 0);
};
WK.normalize.raccolta();
WK.merge.raccolta = function (a, b) {
  var out = { n: Math.max(a.n || 0, b.n || 0), list: (a.list || []).slice() };
  (b.list || []).forEach(function (x) {
    if (out.list.some(function (y) { return y.t === x.t; })) return;
    out.list.push(out.list.some(function (y) { return y.id === x.id; }) ? Object.assign({}, x, { id: ++out.n }) : x);
  });
  return out;
};
function R() { return store.raccolta; }
function save() { WK.save("raccolta"); }
WK.samCount = function () { return R().list.length; };

function here() { return WK.state.tab + "/" + (WK.state.r || ""); }
function known(t) { return WK.known ? WK.known(t) : WK.findDuplicate({ german: t }); }
function add(text, src, keep) {
  var t = String(text || "").replace(/\s+/g, " ").trim().slice(0, MAXLEN), it;
  held = null;
  if (!t) return false;
  if (R().list.some(function (x) { return WK.fold(x.t) === WK.fold(t); })) { WK.toast(tr("sm.dup")); return true; }
  it = keep ? null : known(t);
  if (it) { held = { t: t, src: src || null, it: it, at: here() }; return false; }
  R().list.push(Object.assign({ id: ++R().n, t: t, at: Date.now(), src: src || null }, keep ? { keep: true } : {}));
  save();
  WK.toast(tr("sm.added", { x: t.length > 40 ? t.slice(0, 40) + "…" : t }));
  return true;
}

/* ---------------- barra per raccogliere: uguale in Lesen, Hören e Raccolta ---------------- */
var cur = null;    // fonte della pagina aperta
WK.capBar = function (src, own) {
  cur = src || null;
  if (held && held.at !== here()) held = null;
  var n = R().list.length;
  return '<section class="capbar"><div class="caprow"><textarea id="capText" rows="1" lang="de" placeholder="' + tr("sm.ph") + '" aria-label="' + tr("sm.ph") + '"></textarea><button class="btn" data-act="smadd">' + tr("sm.add") + "</button></div>" +
    '<div class="capfoot"><button class="tinybtn" data-act="smpaste">' + icons.copy + " " + tr("sm.paste") + '</button><button class="tinybtn" data-act="smcard">' + tr("sm.card") + "</button>" +
    (own ? "" : '<button class="tinybtn capgo" data-act="go" data-v="sammlung">' + tr("sm.t") + ' <b id="capN">' + n + "</b></button>") + '</div><div class="capnote" id="capNote" role="status">' + heldHtml() + "</div></section>";
};
function heldHtml() {
  return held ? '<p>' + tr("sm.known", { x: "<b lang=\"de\">" + esc(WK.headword(held.it)) + "</b>" }) + " <span>" + esc(held.it.italian) + '</span></p><div><button class="tinybtn" data-act="smkeep">' + tr("sm.known.add") + '</button><button class="tinybtn" data-act="smdrop">' + tr("sm.known.ok") + "</button></div>" : "";
}
function refresh() { var n = el("capN"), k = el("capNote"); if (k) k.innerHTML = heldHtml(); if (n) n.textContent = R().list.length; if (WK.state.tab === "sammlung") WK.render(true); }
function srcNow() { return cur ? Object.assign({}, typeof cur === "function" ? cur() : cur) : null; }
function clip() {
  try { return navigator.clipboard.readText().then(function (t) { return t; }, function () { return null; }); }
  catch (e) { return Promise.resolve(null); }
}
function needText() { var i = el("capText"); WK.toast(tr("sm.nopaste")); if (i) i.focus(); }
Object.assign(A, {
  // con il campo vuoto prende direttamente ciò che hai appena copiato
  smadd: function () {
    var i = el("capText"); if (!i) return;
    if (i.value.trim()) { add(i.value, srcNow()); i.value = ""; refresh(); return; }
    clip().then(function (t) { if (t && t.trim()) { add(t, srcNow()); refresh(); } else needText(); });
  },
  smkeep: function () { if (held) { add(held.t, held.src, true); refresh(); } },
  smdrop: function () { held = null; refresh(); },
  smpaste: function () { clip().then(function (t) { var i = el("capText"); if (t && t.trim() && i) { i.value = t.trim().slice(0, MAXLEN); i.focus(); } else needText(); }); },
  smcard: function () {
    var i = el("capText"), t = i ? i.value.replace(/\s+/g, " ").trim() : "", src = srcNow(), m = /^(der|die|das)\s+(.+)$/i.exec(t), f = { srcs: src ? [src] : [] };
    // una parola va nel campo tedesco, una frase intera è un esempio
    if (t && (t.length > 60 || /[.!?…]$/.test(t))) f.esempio = t;
    else if (m) { f.type = "sostantivo"; f.articolo = m[1].toLowerCase(); f.german = m[2]; }
    else if (t) { f.german = t; f.type = /^[A-ZÄÖÜ]/.test(t) && t.indexOf(" ") === -1 ? "sostantivo" : t.indexOf(" ") !== -1 ? "espressione" : /(en|ern|eln)$/.test(t) ? "verbo" : "aggettivo"; }
    if (i) i.value = "";
    WK.openForm(f);
  }
});
document.addEventListener("keydown", function (e) { if (e.target.id === "capText" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); A.smadd(); } });

/* ---------------- richiesta per l'IA ---------------- */
var EXAMPLE = { app: "deutschkasten", type: "raccolta", version: 1, items: [
  { quelle: 1, type: "sostantivo", articolo: "die", german: "Entscheidung", plurale: "die Entscheidungen", italian: "la decisione", esempio: "Die Entscheidung ist mir schwergefallen.", esempioTraduzione: "La decisione mi è costata fatica.", note: "eine Entscheidung treffen = prendere una decisione", topics: [] },
  { quelle: 1, type: "verbo", german: "sich bewerben", reggenza: "um + Akkusativ / bei + Dativ", praesens: "bewirbt sich", praeteritum: "bewarb sich", perfekt: "hat sich beworben", italian: "candidarsi", esempio: "Sie bewirbt sich um eine Stelle bei der Stadt.", esempioTraduzione: "Si candida per un posto in Comune.", note: "", topics: [] },
  { quelle: 2, type: "aggettivo", german: "zuverlässig", comparativo: "zuverlässiger", superlativo: "am zuverlässigsten", italian: "affidabile", esempio: "Er ist ein sehr zuverlässiger Kollege.", esempioTraduzione: "È un collega molto affidabile.", note: "", topics: [] },
  { quelle: 3, type: "espressione", german: "etwas in Kauf nehmen", italian: "accettare qualcosa (come inconveniente)", esempio: "Für die ruhige Lage nehme ich den langen Weg in Kauf.", esempioTraduzione: "Per la posizione tranquilla accetto il tragitto lungo.", note: "registro neutro, frequente nei testi B2", topics: [] }
] };
function prompt() {
  var topics = WK.allTopics(), ex = WK.clone(EXAMPLE);
  ex.items.forEach(function (x, i) { x.topics = topics[i] ? [topics[i]] : []; });
  var have = WK.knownList ? tr("sm.ai.have") + "\n" + WK.knownList().join(", ") + "\n\n" : "";
  return tr("sm.ai") + "\n\n" + tr("sm.ai.fields") + "\n\n" + tr("sm.ai.topics") + "\n" + topics.join(" | ") + "\n\n" + have.trim() + "\n\n" + tr("sm.ai.ex") + "\n" + JSON.stringify(ex, null, 1) + "\n\n" + tr("sm.ai.list", { n: R().list.length }) + "\n" +
    R().list.map(function (x) { return x.id + ". " + x.t + (x.src && x.src.title ? "\n   [" + tr("sm.ai.from") + ": " + x.src.title + "]" : "") + (x.keep ? "\n   [" + tr("sm.ai.keep") + "]" : ""); }).join("\n");
}

/* ---------------- lettura della risposta ---------------- */
var KIND = { substantiv: "sostantivo", nomen: "sostantivo", noun: "sostantivo", sostantivo: "sostantivo", verb: "verbo", verbo: "verbo", adjektiv: "aggettivo", adjective: "aggettivo", aggettivo: "aggettivo", adverb: "avverbio", avverbio: "avverbio",
  konjunktion: "congiunzione", conjunction: "congiunzione", congiunzione: "congiunzione", "präposition": "preposizione", preposition: "preposizione", preposizione: "preposizione", ausdruck: "espressione", redewendung: "espressione", wendung: "espressione", expression: "espressione", espressione: "espressione" };
var FIELDS = { sostantivo: ["articolo", "plurale", "femminile", "femminilePlurale"], verbo: ["reggenza", "praesens", "praeteritum", "perfekt"], aggettivo: ["reggenza", "comparativo", "superlativo"], preposizione: ["caso"] };
function str(v, max) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max || 160) : ""; }
function parse(raw) {
  var s = String(raw || "").replace(/^\uFEFF/, ""), a = s.search(/[{[]/), b = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  if (a === -1 || b < a) return null;
  s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch (e) {}
  try { return JSON.parse(s.replace(/,\s*([}\]])/g, "$1")); } catch (e) { return null; }
}
function readItem(x) {
  if (!x || typeof x !== "object") return null;
  var d = { type: KIND[str(x.type).toLowerCase()] || "", german: str(x.german), italian: str(x.italian, 240) };
  var m = /^(der|die|das)\s+(\S.*)$/i.exec(d.german), art = str(x.articolo).toLowerCase();
  if (!d.type) d.type = art || m ? "sostantivo" : "espressione";
  if (d.type === "sostantivo" && m) { d.german = m[2]; if (!art) art = m[1].toLowerCase(); }
  if (!d.german || !d.italian) return null;
  (FIELDS[d.type] || []).forEach(function (k) { d[k] = str(x[k]); });
  if (d.type === "sostantivo") { if (["der", "die", "das"].indexOf(art) === -1) return null; d.articolo = art; }
  if (d.type === "preposizione" && ["Akkusativ", "Dativ", "Genitiv", "Wechselpräposition"].indexOf(d.caso) === -1) d.caso = "Dativ";
  d.esempio = str(x.esempio, 400); d.esempioTraduzione = str(x.esempioTraduzione, 400); d.note = str(x.note, 400);
  var known = WK.allTopics();
  d.topics = (Array.isArray(x.topics) ? x.topics : []).map(function (t) { return known.filter(function (k) { return WK.fold(k) === WK.fold(t); })[0]; }).filter(function (t, i, l) { return t && l.indexOf(t) === i; }).slice(0, 4);
  var from = R().list.filter(function (r) { return r.id === +x.quelle; })[0];
  d.srcs = from && from.src ? [Object.assign({}, from.src)] : [];
  return d;
}
function read(d) {
  var list = Array.isArray(d) ? d : d && (d.items || d.customItems);
  if (!Array.isArray(list)) return null;
  var out = { list: [], drop: 0 }, seen = {};
  list.slice(0, 500).forEach(function (x) {
    var w = readItem(x), k = w && w.type + "|" + WK.lemma(w.german);
    if (!w) { out.drop++; return; }
    if (seen[k]) return;
    seen[k] = 1;
    // una parola che c'è già o che somiglia a un'altra resta fuori finché non decidi tu
    var t = WK.twin ? WK.twin(w) : null, same = t ? null : WK.findDuplicate(w);
    if (same) t = { it: same, kind: "same", why: "same" };
    out.list.push({ d: w, twin: t, act: t ? "skip" : "add" });
  });
  return out;
}
// d: contenuto del file o testo incollato
WK.samImport = function (d) {
  var r = read(typeof d === "string" ? parse(d) : d);
  if (r && !r.list.length && !r.drop) { WK.toast(tr("sm.nonew"), 6000); return true; }
  if (!r) { WK.toast(tr("sm.bad")); return false; }
  if (!r.list.length) { WK.toast(tr("sm.alldrop", { n: r.drop })); return false; }
  pv = r; preview(false);
  return true;
};
WK.isSam = function (d) { return !!d && typeof d === "object" && (Array.isArray(d) || d.type === "raccolta" || (Array.isArray(d.items) && !d.srs && !d.modules)); };
function preview(keep) {
  function of(k) { return pv.list.map(function (x, i) { return { x: x, i: i }; }).filter(function (r) { return (r.x.twin ? r.x.twin.kind : "new") === k; }); }
  function n(act) { return pv.list.filter(function (x) { return x.act === act; }).length; }
  // parola simile o già presente: le due schede a confronto e tre scelte
  function choice(r) {
    var x = r.x;
    return '<div class="pvtwin"><p>' + WK.dupWhy(x.twin) + "</p>" + WK.dupCards([{ it: x.d, tag: tr("sm.pv.tnew") }, { it: x.twin.it, tag: tr("sm.pv.thave") }]) +
      '<div class="seg three" role="group">' + ["skip", "merge", "add"].map(function (a) { return '<button class="' + (x.act === a ? "on" : "") + '" aria-pressed="' + (x.act === a) + '" data-act="smact" data-v="' + a + '" data-id="' + r.i + '">' + tr("sm.c." + a) + "</button>"; }).join("") + "</div></div>";
  }
  var fresh = of("new"), near = of("near"), same = of("same"), a = n("add"), m = n("merge"), open = WK.$(".pvsame"), wide = open ? open.open : !fresh.length && !near.length;
  var h = WK.sheetHead(tr("sm.pv")) + '<p class="setnote" style="margin:0 0 6px">' + (fresh.length ? tr("sm.pv.p") : tr("sm.pv.none")) + (pv.drop ? " " + tr("sm.pv.drop", { n: pv.drop }) : "") + "</p>";
  if (fresh.length) h += '<div class="subh">' + tr("sm.pv.new", { n: fresh.length }) + '</div><div class="pvlist">' + fresh.map(function (r) {
    var w = r.x.d, on = r.x.act === "add";
    return '<button class="pvrow' + (on ? " on" : "") + '" aria-pressed="' + on + '" data-act="smpick" data-v="' + r.i + '" style="--g:' + WK.genderVar(w) + '"><i>' + (on ? "✓" : "") + "</i><span><b>" + esc(WK.headword(w)) + "</b><small>" + esc(w.italian) + "</small></span></button>";
  }).join("") + "</div>";
  if (near.length) h += '<div class="subh">' + tr("sm.pv.near", { n: near.length }) + '</div><p class="setnote" style="margin:0 4px 4px">' + tr("sm.pv.near.p") + "</p>" + near.map(choice).join("");
  if (same.length) h += '<details class="pvsame"' + (wide ? " open" : "") + "><summary>" + tr("sm.pv.same", { n: same.length }) + "</summary>" + same.map(choice).join("") + "</details>";
  if (near.length || same.length) h += '<p class="setnote">' + tr("sm.pv.how") + "</p>";
  h += '<div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="smimport">' + (a && m ? tr("sm.pv.both", { a: a, m: m }) : a ? tr("sm.pv.go", { n: a }) : m ? tr("sm.pv.merge", { n: m }) : tr("sm.pv.skip")) + "</button></div>";
  WK.openSheet(h, keep);
}
Object.assign(A, {
  smpick: function (v) { var x = pv.list[+v]; x.act = x.act === "add" ? "skip" : "add"; preview(true); },
  smact: function (v, i) { pv.list[+i].act = v; preview(true); },
  smimport: function () {
    if (!pv) return;
    var had = pv.list.filter(function (x) { return x.twin && x.act === "skip"; }).length;
    var r = WK.addWords(pv.list.filter(function (x) { return x.act !== "skip"; }).map(function (x) { return { d: x.d, into: x.act === "merge" ? x.twin.it.id : null, apart: !!x.twin }; }));
    pv = null; WK.closeSheet(); WK.render(true);
    var msg = [r.added ? tr("sm.done.add", { n: r.added }) : "", r.merged ? tr("sm.done.merge", { n: r.merged }) : "", !r.added && !r.merged ? tr("sm.done.none") : "", had ? tr("sm.done.had", { n: had }) : ""].filter(Boolean).join(" ");
    if (!R().list.length) { WK.toast(msg); return; }
    WK.openSheet(WK.sheetHead(tr("sm.done")) + '<p style="margin:0;color:var(--ink-2);line-height:1.5">' + msg + " " + tr("sm.done.p", { n: R().list.length }) + '</p><div class="sheet-actions"><button class="btn" data-act="closesheet">' + tr("sm.keep") + '</button><button class="btn ghost" data-act="smclear">' + tr("sm.clear") + "</button></div>");
  },
  smcopy: function () { if (R().list.length) WK.copyText(prompt()); },
  smread: function () { var i = el("smPaste"); if (!i.value.trim()) { i.focus(); return; } if (WK.samImport(i.value)) i.value = ""; },
  smfile: function () { el("importFile") && el("importFile").click(); },
  smdel: function (v, id) { if (delAsk !== id) delAsk = id; else { R().list = R().list.filter(function (x) { return String(x.id) !== id; }); delAsk = null; save(); } WK.render(true); },
  // azzerare chiede due conferme; nella seconda i pulsanti sono scambiati, così un doppio tocco non basta
  smclear: function () {
    WK.openSheet(WK.sheetHead(tr("sm.clear.t")) + '<p style="margin:0;color:var(--ink-2);line-height:1.5">' + tr("sm.clear.p", { n: R().list.length }) + '</p><div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="smclear2">' + tr("sm.clear.1") + "</button></div>");
  },
  smclear2: function () {
    WK.openSheet(WK.sheetHead(tr("sm.clear.t2")) + '<p style="margin:0;color:var(--ink-2);line-height:1.5">' + tr("sm.clear.p2") + '</p><div class="sheet-actions"><button class="btn dangerbtn" data-act="smclear3">' + tr("sm.clear.2") + '</button><button class="btn ghost" data-act="closesheet">' + tr("sm.clear.no") + "</button></div>");
  },
  smclear3: function () { R().list = []; save(); WK.closeSheet(); WK.toast(tr("sm.cleared")); WK.render(true); }
});

/* ---------------- pagina ---------------- */
WK.views.sammlung = function () {
  var list = R().list.slice().reverse(), n = list.length;
  var h = WK.profHead("sammlung", tr("sm.sub")) + WK.capBar(null, true);
  if (!n) h += '<div class="empty"><strong>' + tr("sm.none") + "</strong><p>" + tr("sm.none.p") + "</p></div>";
  else {
    h += '<div class="resultline"><span>' + tr("sm.n", { n: n }) + '</span><button class="linkbtn" data-act="smclear">' + tr("sm.clear") + '</button></div><div class="samlist">' + list.map(function (x) {
      var ask = delAsk === String(x.id), s = x.src, it = known(x.t);
      return '<div class="samrow"><span><b lang="de">' + esc(x.t) + "</b><small>" + esc([s && s.title, WK.fmtDate(new Date(x.at).toISOString())].filter(Boolean).join(" · ")) + "</small>" + (it ? '<small class="samhave">' + tr("sm.known", { x: esc(WK.headword(it)) }) + "</small>" : "") + '</span><button class="tinybtn danger" data-act="smdel" data-id="' + x.id + '" aria-label="' + tr("ok.delete") + '">' + icons.trash + (ask ? " " + tr("pf.d.delq") : "") + "</button></div>";
    }).join("") + "</div>";
  }
  h += '<section class="panel"><h3>' + tr("sm.s1") + "</h3><p>" + tr("sm.s1.p") + '</p><button class="btn block" data-act="smcopy"' + (n ? "" : " disabled") + ">" + icons.copy + " " + tr("sm.copy") + "</button></section>";
  h += '<section class="panel"><h3>' + tr("sm.s2") + "</h3><p>" + tr("sm.s2.p") + '</p><button class="btn ghost block" data-act="smfile">' + tr("sm.file") + '</button><textarea class="bigpaste" id="smPaste" placeholder="' + tr("sm.pasteph") + '" aria-label="' + tr("sm.pasteph") + '"></textarea><button class="btn ghost block" data-act="smread">' + tr("sm.check") + "</button></section>";
  return h + '<p class="setnote">' + tr("sm.backup") + "</p>";
};
WK.leave.sammlung = function () { delAsk = null; held = null; };
// un testo lungo appena incollato non va perso per un aggiornamento di fondo
WK.busy.push(function () { var i = el("smPaste") || el("capText"); return !!(i && i.value.trim()); });
WK._sam = { read: read, parse: parse, prompt: prompt, add: add };
});
