/* =================================================================
   Raccolta — parole e frasi grezze, copiate leggendo o ascoltando.
   Restano qui in attesa: "Copia per l'IA" prepara la richiesta completa,
   l'IA restituisce un file con tutte le specifiche e l'app lo importa.
   Dati: dk_raccolta = { n, list: [{ id, t, at, src: { k, url, title, pod, ep, t } }] }
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store, el = WK.el, A = WK.ACTIONS;
var MAXLEN = 1500, delAsk = null, pv = null;   // pv: { list: [{ d, twin, on }], drop }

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

function add(text, src) {
  var t = String(text || "").replace(/\s+/g, " ").trim().slice(0, MAXLEN);
  if (!t) return false;
  if (R().list.some(function (x) { return WK.fold(x.t) === WK.fold(t); })) { WK.toast(tr("sm.dup")); return true; }
  R().list.push({ id: ++R().n, t: t, at: Date.now(), src: src || null });
  save();
  WK.toast(tr("sm.added", { x: t.length > 40 ? t.slice(0, 40) + "…" : t }));
  return true;
}

/* ---------------- barra per raccogliere: uguale in Lesen, Hören e Raccolta ---------------- */
var cur = null;    // fonte della pagina aperta
WK.capBar = function (src, own) {
  cur = src || null;
  var n = R().list.length;
  return '<section class="capbar"><div class="caprow"><textarea id="capText" rows="1" lang="de" placeholder="' + tr("sm.ph") + '" aria-label="' + tr("sm.ph") + '"></textarea><button class="btn" data-act="smadd">' + tr("sm.add") + "</button></div>" +
    '<div class="capfoot"><button class="tinybtn" data-act="smpaste">' + icons.copy + " " + tr("sm.paste") + '</button><button class="tinybtn" data-act="smcard">' + tr("sm.card") + "</button>" +
    (own ? "" : '<button class="tinybtn capgo" data-act="go" data-v="sammlung">' + tr("sm.t") + ' <b id="capN">' + n + "</b></button>") + "</div></section>";
};
function refresh() { var n = el("capN"); if (n) n.textContent = R().list.length; if (WK.state.tab === "sammlung") WK.render(true); }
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
  return tr("sm.ai") + "\n\n" + tr("sm.ai.fields") + "\n\n" + tr("sm.ai.topics") + "\n" + topics.join(" | ") + "\n\n" + tr("sm.ai.ex") + "\n" + JSON.stringify(ex, null, 1) + "\n\n" + tr("sm.ai.list", { n: R().list.length }) + "\n" +
    R().list.map(function (x) { return x.id + ". " + x.t + (x.src && x.src.title ? "\n   [" + tr("sm.ai.from") + ": " + x.src.title + "]" : ""); }).join("\n");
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
    out.list.push({ d: w, twin: !!WK.findDuplicate(w), on: true });
  });
  return out;
}
// d: contenuto del file o testo incollato
WK.samImport = function (d) {
  var r = read(typeof d === "string" ? parse(d) : d);
  if (!r || (!r.list.length && !r.drop)) { WK.toast(tr("sm.bad")); return false; }
  if (!r.list.length) { WK.toast(tr("sm.alldrop", { n: r.drop })); return false; }
  pv = r; preview(false);
  return true;
};
WK.isSam = function (d) { return !!d && typeof d === "object" && (Array.isArray(d) || d.type === "raccolta" || (Array.isArray(d.items) && !d.srs && !d.modules)); };
function preview(keep) {
  var on = pv.list.filter(function (x) { return x.on; }), twins = on.filter(function (x) { return x.twin; }).length;
  WK.openSheet(WK.sheetHead(tr("sm.pv")) + '<p class="setnote" style="margin:0 0 6px">' + tr("sm.pv.p") + (pv.drop ? " " + tr("sm.pv.drop", { n: pv.drop }) : "") + "</p>" + '<div class="pvlist">' + pv.list.map(function (x, i) {
    var w = x.d;
    return '<button class="pvrow' + (x.on ? " on" : "") + '" aria-pressed="' + x.on + '" data-act="smpick" data-v="' + i + '" style="--g:' + WK.genderVar(w) + '"><i>' + (x.on ? "✓" : "") + "</i><span><b>" + esc(WK.headword(w)) + "</b><small>" + esc(w.italian) + "</small></span>" + (x.twin ? '<span class="pill">' + tr("sm.pv.twin") + "</span>" : "") + "</button>";
  }).join("") + "</div>" + (twins ? '<p class="setnote">' + tr("sm.pv.twins") + "</p>" : "") +
    '<div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="smimport"' + (on.length ? "" : " disabled") + ">" + tr("sm.pv.go", { n: on.length }) + "</button></div>", keep);
}
Object.assign(A, {
  smpick: function (v) { pv.list[+v].on = !pv.list[+v].on; preview(true); },
  smimport: function () {
    var r = WK.addWords(pv.list.filter(function (x) { return x.on; }).map(function (x) { return x.d; }));
    pv = null; WK.closeSheet(); WK.render(true);
    var msg = [r.added ? tr("sm.done.add", { n: r.added }) : "", r.merged ? tr("sm.done.merge", { n: r.merged }) : ""].filter(Boolean).join(" ");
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
  var h = WK.topbar(tr("sm.t"), tr("sm.sub")) + WK.capBar(null, true);
  if (!n) h += '<div class="empty"><strong>' + tr("sm.none") + "</strong><p>" + tr("sm.none.p") + "</p></div>";
  else {
    h += '<div class="resultline"><span>' + tr("sm.n", { n: n }) + '</span><button class="linkbtn" data-act="smclear">' + tr("sm.clear") + '</button></div><div class="samlist">' + list.map(function (x) {
      var ask = delAsk === String(x.id), s = x.src;
      return '<div class="samrow"><span><b lang="de">' + esc(x.t) + "</b><small>" + esc([s && s.title, WK.fmtDate(new Date(x.at).toISOString())].filter(Boolean).join(" · ")) + '</small></span><button class="tinybtn danger" data-act="smdel" data-id="' + x.id + '" aria-label="' + tr("ok.delete") + '">' + icons.trash + (ask ? " " + tr("pf.d.delq") : "") + "</button></div>";
    }).join("") + "</div>";
  }
  h += '<section class="panel"><h3>' + tr("sm.s1") + "</h3><p>" + tr("sm.s1.p") + '</p><button class="btn block" data-act="smcopy"' + (n ? "" : " disabled") + ">" + icons.copy + " " + tr("sm.copy") + "</button></section>";
  h += '<section class="panel"><h3>' + tr("sm.s2") + "</h3><p>" + tr("sm.s2.p") + '</p><button class="btn ghost block" data-act="smfile">' + tr("sm.file") + '</button><textarea class="bigpaste" id="smPaste" placeholder="' + tr("sm.pasteph") + '" aria-label="' + tr("sm.pasteph") + '"></textarea><button class="btn ghost block" data-act="smread">' + tr("sm.check") + "</button></section>";
  return h + '<p class="setnote">' + tr("sm.backup") + "</p>";
};
WK.leave.sammlung = function () { delAsk = null; };
// un testo lungo appena incollato non va perso per un aggiornamento di fondo
WK.busy.push(function () { var i = el("smPaste") || el("capText"); return !!(i && i.value.trim()); });
WK._sam = { read: read, parse: parse, prompt: prompt, add: add };
});
