/* =================================================================
   Doppioni — riconosce le parole che ci sono già e unisce quelle doppie.
   WK.twin(parola) → { it, kind, why } oppure null
     kind "same": è la stessa parola, anche al plurale, coniugata o con
                  «etwas», «jemanden» o la preposizione in più
     kind "near": le somiglia, ma decide la persona (altro articolo, altra
                  categoria, con o senza «sich», altra traduzione)
   La pagina "doppioni" cerca le coppie già presenti nel lessico.
   Le coppie dichiarate diverse stanno in dk_prefs.notDup = { "id|id": 1 }.
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, store = WK.store, A = WK.ACTIONS;
function set(s) { var o = {}; s.split(" ").forEach(function (x) { o[x] = 1; }); return o; }
var FILL = set("etwas etw jemanden jemandem jemand jdn jdm jmdn jmdm jd sich akkusativ dativ genitiv akk dat gen");
var ART = set("der die das den dem des ein eine einen einem einer eines");
var PREP = set("an auf aus bei durch für gegen in mit nach über um unter von vor zu zwischen wegen");
var STOP = set("il lo la i gli le l un uno una di a da in con su per tra fra del della dei delle al alla qualcosa qualcuno qc qcn qn essere avere fare si o e che");
function own(it) { return String(it.id).indexOf("custom_") === 0; }

/* ---------------- confronto ---------------- */
// "sich freuen auf" → freuen; "eine Rolle spielen" → rolle spielen
function core(s) {
  var t = WK.lemma(s).split(" ").filter(function (x) { return x && !FILL[x]; }), n = t.filter(function (x) { return !ART[x]; });
  if (n.length) t = n;
  while (t.length > 1 && PREP[t[t.length - 1]]) t.pop();
  return t.join(" ");
}
// una scheda può contenere più parole: "äußern / sich äußern", "Falschmeldung / Fake News"
function variants(s) {
  var list = String(s || "").replace(/\([^)]*\)/g, " ").split(/\s+\/\s+/);
  return list.map(function (x) { return { full: WK.lemma(x), core: core(x), sich: /(^|\s)sich(\s|$)/i.test(x) }; }).filter(function (v) { return v.core && !(list.length > 1 && PREP[v.core]); });
}
// forme scritte nella scheda: plurale, femminile, tempi del verbo, comparativo
var FORMS = { sostantivo: [["plurale", "plural"], ["femminile", "fem"], ["femminilePlurale", "fem"]], verbo: [["praesens", "verb"], ["praeteritum", "verb"], ["perfekt", "verb"]], aggettivo: [["comparativo", "comp"], ["superlativo", "comp"]] };
function form(s) { return /^\s*[—–-]/.test(s || "") ? "" : WK.lemma(String(s || "").replace(/\([^)]*\)/g, " ")).replace(/(^| )sich(?= |$)/g, " ").replace(/^\s*(hat|ist|am)\s+/, "").replace(/\s+/g, " ").trim(); }

var ix = null;
// l'indice vale solo per il calcolo in corso: le parole possono cambiare in ogni momento
function index() {
  if (ix) return ix;
  ix = { heads: new Map(), forms: new Map() };
  function put(m, k, v) { if (!k) return; if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); }
  WK.allItems().forEach(function (it) {
    variants(it.german).forEach(function (v) { put(ix.heads, v.core, { it: it, sich: v.sich }); });
    (FORMS[it.type] || []).forEach(function (f) { String(it[f[0]] || "").split(" / ").forEach(function (p) { put(ix.forms, form(p), { it: it, how: f[1] }); }); });
  });
  setTimeout(function () { ix = null; }, 0);
  return ix;
}
function gloss(s) {
  var all = WK.fold(s).split(/[^a-z0-9]+/).filter(Boolean), t = all.filter(function (x) { return !STOP[x]; });
  return t.length ? t : all;
}
// le due traduzioni hanno almeno una parola in comune, anche se declinata (orgoglio, orgoglioso)
function alike(a, b) {
  a = gloss(a); b = gloss(b);
  if (!a.length || !b.length) return true;
  return a.some(function (x) { return b.some(function (y) {
    if (x === y) return true;
    var n = Math.max(4, Math.min(x.length, y.length) - 2);
    return x.length >= n && y.length >= n && x.slice(0, n) === y.slice(0, n);
  }); });
}
function judge(d, it, how, sich) {
  var pair = [d.type, it.type], open = !d.type, same = d.type === it.type;
  var fits = open || same || pair.indexOf("espressione") !== -1 || (pair.indexOf("aggettivo") !== -1 && pair.indexOf("avverbio") !== -1);
  if (how && !open && !same) return null;                    // "begeistert" aggettivo non è il doppione del verbo
  var means = alike(d.italian, it.italian);
  if (!fits) return means ? { it: it, kind: "near", why: "type" } : null;   // der Arm e arm: due parole
  if (same && !how && d.articolo && it.articolo && d.type === "sostantivo" && d.articolo !== it.articolo) return { it: it, kind: "near", why: "art" };
  if (sich && !open) return { it: it, kind: "near", why: "sich" };
  if (!means) return { it: it, kind: "near", why: "sense" };
  return { it: it, kind: "same", why: how || "same" };
}
// tutte le schede che corrispondono, la più vicina per prima
function matches(d) {
  var x = index(), best = new Map();
  function add(r, d1) {
    if (!r || r.it.id === d.id) return;
    r.p = (r.kind === "same" ? 0 : 10) + (d.type && r.it.type !== d.type ? 2 : 0) + (r.why === "same" ? 0 : 1) + (String(r.it.german).indexOf(d1) === -1 ? 0.5 : 0) + (own(r.it) ? 0.1 : 0);
    var o = best.get(r.it.id);
    if (!o || r.p < o.p) best.set(r.it.id, r);
  }
  var bare = String(d.german || "").replace(/^(der|die|das|sich)\s+/i, "").trim();
  variants(d.german).forEach(function (v) {
    (x.heads.get(v.core) || []).forEach(function (h) { add(judge(d, h.it, null, h.sich !== v.sich && (h.it.type === "verbo" || d.type === "verbo")), bare); });
    (x.forms.get(form(v.full)) || []).forEach(function (h) { add(judge(d, h.it, h.how), bare); });
  });
  // il contrario: nel lessico c'è già il plurale di questa parola
  if (d.type === "sostantivo" && form(d.plurale)) (x.heads.get(form(d.plurale)) || []).forEach(function (h) { if (h.it.type === "sostantivo") add(judge(d, h.it, "plural"), bare); });
  return Array.from(best.values()).sort(function (a, b) { return a.p - b.p; });
}
WK.twin = function (d) { return matches(d)[0] || null; };
// un testo grezzo, di cui si sa solo com'è scritto
WK.known = function (text) {
  var t = String(text || "").trim(), m = /^(der|die|das)\s+([^\s]+)$/i.exec(t);
  var r = WK.twin(m ? { german: m[2], type: "sostantivo", articolo: m[1].toLowerCase() } : { german: t });
  return r && r.kind === "same" ? r.it : null;
};
// parole da nominare nella richiesta per l'IA: le frasi intere non servono
WK.knownList = function () {
  var seen = {};
  return WK.allItems().map(function (i) { return String(i.german).replace(/\s*\([^)]*\)/g, "").trim(); }).filter(function (g) {
    var k = WK.lemma(g);
    if (!k || seen[k] || /[.!?…]\s*$|\.\.\./.test(g) || g.split(/\s+/).length > 6) return false;
    return (seen[k] = 1);
  }).sort(function (a, b) { return a.localeCompare(b, "de"); });
};

/* ---------------- due schede a confronto ---------------- */
// list: [{ it, tag }]
WK.dupCards = function (list) {
  return '<div class="dpcards">' + list.map(function (x) {
    var it = x.it;
    return '<div class="dpcard" style="--g:' + WK.genderVar(it) + '"><em>' + x.tag + '</em><b lang="de">' + esc(WK.headword(it)) + "</b><span>" + esc(it.italian) + "</span>" + (it.esempio ? '<small lang="de">' + esc(it.esempio) + "</small>" : "") + "</div>";
  }).join("") + "</div>";
};
WK.dupWhy = function (r) { return tr("dp.why." + r.why); };

/* ---------------- coppie già presenti ---------------- */
function okMap() { var p = store.prefs; if (!p.notDup || typeof p.notDup !== "object") p.notDup = {}; return p.notDup; }
function key(a, b) { return [a.id, b.id].sort().join("|"); }
// due schede della classe sono volute così: le mostro solo se sono scritte proprio uguali
function pairs() {
  var best = new Map(), ok = okMap();
  WK.allItems().forEach(function (it, n) {
    matches(it).forEach(function (r) {
      if (!own(it) && !own(r.it) && (r.why !== "same" || WK.lemma(it.german) !== WK.lemma(r.it.german))) return;
      var k = key(it, r.it), o = best.get(k);
      if (ok[k] || (o && o.p <= r.p)) return;
      best.set(k, { k: k, a: it, b: r.it, kind: r.kind, why: r.why, p: r.p, n: o ? o.n : n });
    });
  });
  return Array.from(best.values()).sort(function (x, y) { return (x.kind === y.kind ? 0 : x.kind === "same" ? -1 : 1) || x.n - y.n; }).map(function (x) {
    // resta la scheda della classe, che continua ad aggiornarsi; fra due uguali, quella più ripassata
    var box = function (i) { return WK.srsOf(i.id).box || 0; };
    var swap = own(x.a) !== own(x.b) ? own(x.a) : box(x.b) > box(x.a);
    x.keep = swap ? x.b : x.a; x.gone = swap ? x.a : x.b;
    return x;
  });
}
WK.dupPairs = pairs;
// parola aggiunta sapendo che ce n'è una simile: non la ripropongo come doppione
WK.keepApart = function (it) { ix = null; var ok = okMap(), l = matches(it); l.forEach(function (r) { ok[key(it, r.it)] = 1; }); if (l.length) WK.save("prefs"); };

var last = null;    // ultima unione, per poterla annullare
function copy(x) { return x === undefined ? undefined : WK.clone(x); }
function put(o, k, v) { if (v === undefined) delete o[k]; else o[k] = v; }
function customOf(id) { return store.custom.filter(function (i) { return i.id === id; })[0]; }
function saveAll() { ["custom", "overrides", "srs", "flags", "deleted"].forEach(function (k) { WK.save(k); }); ix = null; }
function joinSrs(a, b) {
  if (!a || !b) return a || b;
  var out = Object.assign({}, (b.box || 0) > (a.box || 0) ? b : a), l = [a.last, b.last].filter(Boolean).sort().pop();
  out.right = (a.right || 0) + (b.right || 0); out.wrong = (a.wrong || 0) + (b.wrong || 0);
  if (l) out.last = l;
  return out;
}
function unite(x) {
  var K = x.keep.id, G = x.gone.id, s = store;
  last = { K: K, G: G, name: WK.headword(x.keep), kc: copy(customOf(K)), gc: copy(customOf(G)), ov: copy(s.overrides[K]), sk: copy(s.srs[K]), sg: copy(s.srs[G]), fk: copy(s.flags[K]), fg: copy(s.flags[G]) };
  WK.completeWord(x.keep, Object.assign({}, x.gone, { note: x.gone.note || "" }));
  put(s.srs, K, joinSrs(s.srs[K], s.srs[G])); delete s.srs[G];
  if (s.flags[G]) s.flags[K] = true;
  delete s.flags[G];
  if (last.gc) s.custom = s.custom.filter(function (i) { return i.id !== G; });
  else if (s.deleted.indexOf(G) === -1) s.deleted.push(G);
  saveAll();
}
Object.assign(A, {
  dupopen: function () { WK.closeSheet(); WK.go("doppioni"); },
  dpmerge: function (k) {
    var x = pairs().filter(function (y) { return y.k === k; })[0];
    if (x) unite(x);
    WK.render(true);
  },
  dpdiff: function (k) { okMap()[k] = 1; WK.save("prefs"); WK.render(true); },
  dpundo: function () {
    var u = last, s = store; if (!u) return;
    if (u.kc) s.custom = s.custom.map(function (i) { return i.id === u.K ? u.kc : i; });
    if (u.gc) s.custom = s.custom.filter(function (i) { return i.id !== u.G; }).concat([u.gc]);
    else s.deleted = s.deleted.filter(function (i) { return i !== u.G; });
    put(s.overrides, u.K, u.ov); put(s.srs, u.K, u.sk); put(s.srs, u.G, u.sg); put(s.flags, u.K, u.fk); put(s.flags, u.G, u.fg);
    last = null; saveAll(); WK.toast(tr("dp.undone")); WK.render(true);
  }
});
WK.views.doppioni = function () {
  var list = pairs(), h = WK.topbar(tr("dp.t"), list.length ? tr("dp.n", { n: list.length }) : "");
  if (last) h += '<div class="dpundo" role="status"><span>' + esc(tr("dp.done", { x: last.name })) + '</span><button class="tinybtn" data-act="dpundo">' + tr("ok.cancel") + "</button></div>";
  if (!list.length) return h + '<div class="empty"><strong>' + tr("dp.none") + "</strong><p>" + tr("dp.none.p") + "</p></div>";
  h += '<p class="setnote" style="margin:0">' + tr("dp.p") + "</p>";
  return h + list.map(function (x) {
    function tag(it) { return tr(own(it) ? "dp.own" : "dp.class"); }
    return '<section class="panel"><h3>' + WK.dupWhy(x) + "</h3>" + WK.dupCards([{ it: x.keep, tag: tag(x.keep) }, { it: x.gone, tag: tag(x.gone) }]) +
      '<div class="dpacts"><button class="btn' + (x.kind === "same" ? "" : " ghost") + '" data-act="dpmerge" data-v="' + esc(x.k) + '">' + tr("dp.merge") + '</button><button class="btn' + (x.kind === "same" ? " ghost" : "") + '" data-act="dpdiff" data-v="' + esc(x.k) + '">' + tr("dp.diff") + "</button></div></section>";
  }).join("");
};
WK.leave.doppioni = function () { last = null; };
// invito in cima al Lessico: compare solo se c'è qualcosa da controllare
WK.dupCard = function () {
  var n = pairs().length;
  return n ? '<div class="movecard"><button data-act="dupopen"><b>' + tr("dp.card", { n: n }) + "</b><small>" + tr("dp.card.p") + "</small></button></div>" : "";
};
});
