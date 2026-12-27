/* =================================================================
   Schreiben e Sprechen — prove come all'esame B1.
   data/aufgaben.json   tracce comuni
   dk_pruefung          prove fatte, bozze, appunti, tracce personali

   La correzione la fa un'IA esterna: l'app prepara la richiesta da copiare e
   legge il riquadro ===DEUTSCHKASTEN=== … ===ENDE=== incollato al ritorno.
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, tp = WK.tp, esc = WK.esc, icons = WK.icons, store = WK.store, el = WK.el, A = WK.ACTIONS;
var OPEN = "===DEUTSCHKASTEN===", CLOSE = "===ENDE===", UML = ["ä", "ö", "ü", "ß", "Ä", "Ö", "Ü", "„", "“"];
// pesi della prova completa: Schreiben come nel regolamento, Sprechen indicativo
var WEIGHT = { 1: 40, 2: 40, 3: 20 };
var OV_MAX = 20;       // parole in un ripasso mirato

// frasi utili (contenuto didattico: tedesco con traduzione)
var HINTS = {
  s1: [["Liebe Anna, / Lieber Paul,", "Cara Anna, / Caro Paul,"], ["Wie geht es dir? Ich hoffe, alles ist gut bei dir.", "Come stai? Spero che da te vada tutto bene."], ["Besonders gut hat mir gefallen, dass …", "Mi è piaciuto particolarmente che …"], ["Hast du Lust, … zu …?", "Hai voglia di …?"], ["Ich freue mich auf deine Antwort. Liebe Grüße", "Aspetto con piacere la tua risposta. Cari saluti"]],
  s2: [["Meiner Meinung nach …", "Secondo me …"], ["Ich bin (nicht) der Meinung, dass …", "(Non) sono dell’opinione che …"], ["Einerseits …, andererseits …", "Da un lato …, dall’altro …"], ["Ein großer Vorteil ist, dass …", "Un grande vantaggio è che …"], ["Aus diesem Grund finde ich …", "Per questo motivo trovo …"]],
  s3: [["Sehr geehrte Frau …, / Sehr geehrter Herr …,", "Gentile signora …, / Gentile signor …,"], ["Leider kann ich … nicht …, weil …", "Purtroppo non posso …, perché …"], ["Ich bitte um Entschuldigung.", "Chiedo scusa."], ["Wäre es möglich, einen neuen Termin zu vereinbaren?", "Sarebbe possibile fissare un nuovo appuntamento?"], ["Mit freundlichen Grüßen", "Cordiali saluti"]],
  p1: [["Wie wäre es, wenn wir …?", "Che ne diresti se …?"], ["Ich schlage vor, dass wir …", "Propongo di …"], ["Das ist eine gute Idee, aber …", "È una buona idea, però …"], ["Da kann ich leider nicht. Geht es auch am …?", "Purtroppo lì non posso. Va bene anche …?"], ["Einverstanden! Dann machen wir das so.", "D’accordo! Allora facciamo così."]],
  p2: [["Das Thema meiner Präsentation ist …", "Il tema della mia presentazione è …"], ["Zuerst spreche ich über …, danach …, zum Schluss …", "Prima parlo di …, poi …, infine …"], ["Ich persönlich habe die Erfahrung gemacht, dass …", "Personalmente ho fatto l’esperienza che …"], ["In meinem Heimatland ist es üblich, dass …", "Nel mio Paese è normale che …"], ["Ein Vorteil / Nachteil ist, dass …", "Un vantaggio / svantaggio è che …"], ["Vielen Dank für Ihre Aufmerksamkeit!", "Grazie mille per l’attenzione!"]],
  p3: [["Deine Präsentation hat mir gut gefallen, weil …", "La tua presentazione mi è piaciuta, perché …"], ["Besonders interessant fand ich …", "Ho trovato particolarmente interessante …"], ["Ich möchte gern wissen, ob / warum …", "Vorrei sapere se / perché …"], ["Danke für die Frage. Ich denke, dass …", "Grazie per la domanda. Penso che …"]]
};

/* ---------------- dati ---------------- */
WK.normalize.pruefung = function () {
  var s = store.pruefung = store.pruefung && typeof store.pruefung === "object" ? store.pruefung : {};
  ["runs", "own"].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
  ["drafts", "talks", "notes", "seen"].forEach(function (k) { if (!s[k] || typeof s[k] !== "object") s[k] = {}; });
  // una bozza scritta ha sempre i suoi testi: se il dato è rovinato si riparte puliti invece di bloccare la pagina
  Object.keys(s.drafts).forEach(function (k) { if (!s.drafts[k] || typeof s.drafts[k].texts !== "object" || !s.drafts[k].texts) delete s.drafts[k]; });
};
WK.normalize.pruefung();
WK.merge.pruefung = function (a, b) {
  var out = Object.assign({}, b, a);
  function graded(r) { return r.parts.reduce(function (n, p) { return n + (p.ev ? 2 : 0) + (p.fix ? 1 : 0); }, 0); }
  out.runs = (a.runs || []).slice();
  (b.runs || []).forEach(function (r) {
    var i = out.runs.map(function (x) { return x.id; }).indexOf(r.id);
    if (i === -1) out.runs.push(r); else if (graded(r) > graded(out.runs[i])) out.runs[i] = r;
  });
  out.runs.sort(function (x, y) { return x.at - y.at; });
  out.own = (a.own || []).slice();
  (b.own || []).forEach(function (t) { if (!out.own.some(function (x) { return x.id === t.id; })) out.own.push(t); });
  ["drafts", "talks", "notes"].forEach(function (k) {
    out[k] = Object.assign({}, b[k], a[k]);
    Object.keys(b[k] || {}).forEach(function (id) { if (a[k] && a[k][id] && (b[k][id].at || 0) > (a[k][id].at || 0)) out[k][id] = b[k][id]; });
  });
  out.seen = Object.assign({}, b.seen, a.seen);
  return out;
};
function S() { return store.pruefung; }
function save() { WK.save("pruefung"); }
// scritto e orale hanno bozze separate: la prova completa ha lo stesso codice nei due moduli
function drafts(skill) { return skill === "sprechen" ? S().talks : S().drafts; }
function base() { var d = WK.data.aufgaben; return d && !d.error ? d : { sets: [], tasks: [] }; }
function tasks(skill) { return base().tasks.concat(S().own.map(function (t) { return Object.assign({ own: true }, t); })).filter(function (t) { return !skill || t.skill === skill; }); }
function task(id) { return tasks().filter(function (t) { return t.id === id; })[0] || null; }
// una "prova" è una traccia singola oppure un set completo: chiave = id della traccia o "f:<set>"
function unit(skill, key) {
  if (key.indexOf("f:") !== 0) { var t = task(key); return t && t.skill === skill ? { key: key, type: t.type, title: t.title, min: t.min, tasks: [t] } : null; }
  var set = base().sets.filter(function (x) { return "f:" + x.id === key; })[0];
  var list = base().tasks.filter(function (t) { return set && t.set === set.id && t.skill === skill; }).sort(function (a, b) { return a.type - b.type; });
  return list.length === 3 ? { key: key, type: "k", title: set.title, min: skill === "schreiben" ? set.min || 60 : list.reduce(function (s, t) { return s + t.min; }, 0), tasks: list } : null;
}
function units(skill, type) {
  if (type === "k") return base().sets.map(function (s) { return unit(skill, "f:" + s.id); }).filter(Boolean);
  return tasks(skill).filter(function (t) { return String(t.type) === String(type); }).map(function (t) { return unit(skill, t.id); });
}
function runsOf(skill, key) { return S().runs.filter(function (r) { return r.skill === skill && (!key || r.key === key); }); }
function run(id) { return S().runs.filter(function (r) { return r.id === id; })[0] || null; }
// con le tre parti di Schreiben il voto è la media pesata; finché manca una parte non c'è voto complessivo
function grade(r) {
  if (r.parts.length === 1) return r.parts[0].ev ? r.parts[0].ev.grade : null;
  if (r.parts.some(function (p) { return !p.ev || p.ev.grade == null; })) return null;
  var w = 0, s = 0;
  r.parts.forEach(function (p) { w += WEIGHT[p.type]; s += p.ev.grade * WEIGHT[p.type]; });
  return Math.round(s / w * 10) / 10;
}
function words(t) { return (String(t || "").match(/[\p{L}\p{N}][\p{L}\p{N}'’.\-]*/gu) || []).length; }
function fmtG(g) { return g == null ? "–" : String(g).replace(".", ","); }
function fmtDay(at) { return WK.fmtDate(new Date(at).toISOString()); }
function minutes(sec) { return Math.max(sec ? 1 : 0, Math.round(sec / 60)); }
function sub(type, skill) { return tr("pf.g" + type + (skill === "sprechen" ? ".p" : ".s")); }
function groupName(type, skill) { return type === "k" ? sub("k", skill) : "Aufgabe " + type; }

/* ---------------- pezzi grafici ---------------- */
function diffHtml(d) { return '<span class="diff d' + d + '" aria-label="' + tr("pf.diff") + ": " + tr("pf.diff" + d) + '"><i></i><i></i><i></i> ' + tr("pf.diff" + d) + "</span>"; }
function unitDiff(u) { return Math.max.apply(null, u.tasks.map(function (t) { return t.diff || 2; })); }
function textHtml(t) {
  return '<div class="tasktext" lang="de">' + (t.text || []).map(function (b) {
    if (b.h) return "<h4>" + esc(b.h) + "</h4>";
    if (b.ul) return "<ul>" + b.ul.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (b.q) return "<blockquote><p>" + esc(b.q) + "</p><cite>" + esc([b.by, b.src].filter(Boolean).join(" · ")) + "</cite></blockquote>";
    return "<p>" + esc(b.p).replace(/\n/g, "<br>") + "</p>";
  }).join("") + (t.slides ? '<ol class="slides">' + t.slides.map(function (s) { return "<li><b>" + esc(s[0]) + "</b> " + esc(s[1]) + "</li>"; }).join("") + "</ol>" : "") + "</div>";
}
function textPlain(t) {
  return (t.text || []).map(function (b) {
    return b.h || (b.ul ? b.ul.map(function (x) { return "- " + x; }).join("\n") : b.q ? "„" + b.q + "“ (" + [b.by, b.src].filter(Boolean).join(", ") + ")" : b.p);
  }).concat((t.slides || []).map(function (s, i) { return "Folie " + (i + 1) + " – " + s[0] + ": " + s[1]; })).join("\n");
}
function hintsHtml(k) {
  return (HINTS[k] || []).length ? '<details class="setgroup"><summary>' + tr("pf.s.hints") + "<small>Aufgabe " + k[1] + '</small></summary><div class="setgroup-body">' + HINTS[k].map(function (x) {
    return '<div class="example"><button class="speak" data-act="gsay" data-v="' + esc(x[0]) + '" aria-label="' + tr("lx.listen") + '">' + icons.sound + "</button><span><b lang=\"de\">" + esc(x[0]) + "</b><em>" + esc(x[1]) + "</em></span></div>";
  }).join("") + "</div></details>" : "";
}
function wordsOf(topic) { return WK.allItems().filter(function (i) { return (i.topics || []).indexOf(topic) !== -1; }); }
function prepHtml(topics, gram) {
  var h = topics.map(function (x) {
    var n = wordsOf(x).length;
    return n ? '<button class="rowlink" data-act="ptopic" data-v="' + esc(x) + '"><span>' + esc(tp(x)) + "</span><small>" + tr("pf.prep.w", { n: Math.min(n, OV_MAX) }) + " ›</small></button>" : "";
  }).join("") + gram.map(function (g) {
    var t = WK.gramTopic(g);
    return t ? '<button class="rowlink" data-act="pgram" data-v="' + esc(g) + '"><span>' + esc(t.title) + "</span><small>" + tr("pf.prep.g") + " ›</small></button>" : "";
  }).join("");
  return h;
}
function uniq(lists) { var o = []; lists.forEach(function (l) { (l || []).forEach(function (x) { if (o.indexOf(x) === -1) o.push(x); }); }); return o; }
function here() { return WK.state.tab + (WK.state.r ? "/" + WK.state.r : ""); }
function setRet(label) { WK.state.ret = { path: here(), label: label }; }
function curLabel() {
  var p = WK.state.r.split("/"), r = p[0] === "run" && run(p[1]), u = p[0] === "t" && unit(WK.state.tab, p.slice(1).join("/"));
  return (r && r.title) || (u && u.title) || tr("tab." + WK.state.tab);
}
// ripasso mirato: prima le parole che sai meno, al massimo venti
A.ptopic = function (x) {
  var list = WK.shuffle(wordsOf(x)).sort(function (a, b) { return WK.srsOf(a.id).box - WK.srsOf(b.id).box; }).slice(0, OV_MAX);
  setRet(curLabel());
  WK.startSession(list, tp(x));
};
A.pgram = function (g) { setRet(curLabel()); WK.go("grammatik/" + g); };

/* ---------------- grafico dei voti ---------------- */
function chartHtml(list, id) {
  var pts = list.map(function (r) { return { r: r, g: grade(r) }; }).filter(function (p) { return p.g != null; }).slice(-14);
  if (pts.length < 2) return '<p class="setnote">' + tr("pf.x.need") + "</p>";
  var W = 340, HH = 150, L = 24, R = 34, T = 14, B = 22, n = pts.length;
  function x(i) { return L + (W - L - R) * i / (n - 1); }
  function y(g) { return T + (HH - T - B) * (1 - g / 10); }
  var h = '<figure class="gchart"><figcaption>' + tr("pf.x.trend") + '</figcaption><svg viewBox="0 0 ' + W + " " + HH + '" role="img" aria-label="' + tr("pf.x.trend") + '">';
  [0, 5, 10].forEach(function (v) { h += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 3.5) + '" text-anchor="end">' + v + "</text>"; });
  h += '<line class="ref" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(6) + '" y2="' + y(6) + '"/>';
  h += '<polyline class="ln" points="' + pts.map(function (p, i) { return x(i).toFixed(1) + "," + y(p.g).toFixed(1); }).join(" ") + '"/>';
  pts.forEach(function (p, i) {
    h += '<g class="pt" tabindex="0" role="button" data-act="ppoint" data-v="' + p.r.id + '" data-id="' + id + '" aria-label="' + esc(p.r.title + ", " + fmtDay(p.r.at) + ": " + fmtG(p.g)) + '"><circle class="hit" cx="' + x(i).toFixed(1) + '" cy="' + y(p.g).toFixed(1) + '" r="16"/><circle class="dot" cx="' + x(i).toFixed(1) + '" cy="' + y(p.g).toFixed(1) + '" r="4.5"/></g>';
  });
  // la scritta della sufficienza va dalla parte libera della riga: sotto se i primi voti sono sopra, e viceversa
  h += '<text class="reft" x="' + (L + 2) + '" y="' + (y(6) + (Math.min(pts[0].g, n < 6 ? pts[0].g : pts[1].g) >= 6 ? 12 : -5)) + '">' + tr("pf.x.pass") + " 6</text>";
  h += '<text class="end" x="' + (x(n - 1) + 9) + '" y="' + (y(pts[n - 1].g) + 4) + '">' + fmtG(pts[n - 1].g) + "</text>";
  h += '<text x="' + L + '" y="' + (HH - 6) + '">' + fmtDay(pts[0].r.at) + '</text><text x="' + (W - R) + '" y="' + (HH - 6) + '" text-anchor="end">' + fmtDay(pts[n - 1].r.at) + "</text></svg>";
  h += '<p class="gtip" id="tip-' + id + '" aria-live="polite">' + tipText(pts[n - 1].r) + "</p>";
  h += "<details><summary>" + tr("pf.x.table") + '</summary><table class="gtable">' + pts.slice().reverse().map(function (p) { return "<tr><td>" + fmtDay(p.r.at) + "</td><td>" + esc(p.r.title) + "</td><td>" + fmtG(p.g) + "</td></tr>"; }).join("") + "</table></details></figure>";
  return h;
}
function tipText(r) { return '<button class="linkbtn" data-act="go" data-v="' + r.skill + "/run/" + r.id + '">' + esc(r.title) + "</button> · " + esc(groupName(r.type, r.skill)) + " · " + fmtDay(r.at) + " · <b>" + fmtG(grade(r)) + "</b>/10"; }
A.ppoint = function (rid, id) { var r = run(rid), t = el("tip-" + id); if (r && t) t.innerHTML = tipText(r); };
["pointerover", "focusin"].forEach(function (ev) { document.addEventListener(ev, function (e) { var g = e.target.closest && e.target.closest(".gchart .pt"); if (g) A.ppoint(g.getAttribute("data-v"), g.getAttribute("data-id")); }); });

function statsHtml(skill, full) {
  var list = runsOf(skill), gs = list.map(grade).filter(function (g) { return g != null; }), weak = {};
  if (!list.length) return full ? "" : '<p class="setnote">' + tr("prof.none") + "</p>";
  list.forEach(function (r) { r.parts.forEach(function (p) { ((p.ev && p.ev.review) || []).forEach(function (x) { weak[x] = (weak[x] || 0) + 1; }); }); });
  var top = Object.keys(weak).sort(function (a, b) { return weak[b] - weak[a]; }).slice(0, 5);
  var h = '<div class="statgrid">' + WK.statBox(list.length, tr("pf.x.runs"), skill + "/alle") + WK.statBox(gs.length ? fmtG(Math.round(gs.reduce(function (a, b) { return a + b; }, 0) / gs.length * 10) / 10) : "–", tr("pf.x.avg")) + WK.statBox(gs.length ? fmtG(Math.max.apply(null, gs)) : "–", tr("pf.x.best")) + "</div>";
  h += '<div style="--c:var(--c-' + skill + ')">' + chartHtml(list, skill + (full ? "p" : "")) + "</div>";
  if (top.length) h += '<div class="subh">' + tr("pf.x.weak") + "</div>" + reviewHtml(top);
  return h;
}
["schreiben", "sprechen"].forEach(function (sk) { WK.stats.push(function () { var h = statsHtml(sk, true); return h ? '<h2 class="section-h">' + tr("tab." + sk) + "</h2>" + h : ""; }); });

// una voce "da rivedere" diventa un link se nomina un argomento o una scheda di grammatica
function plain(x) { return " " + WK.fold(x).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim() + " "; }
// parole che bastano a riconoscere una scheda, in tedesco e in italiano (senza accenti)
var GKEYS = [["verbprep", /verben mit prapos|verbi con prepos|\b(worauf|darauf)\b/], ["wechsel", /wechselprap|preposizioni (miste|doppie)|wo oder wohin/], ["konj2", /konjunktiv|condizionale/], ["perfekt", /perfekt|passato prossimo/], ["passiv", /passiv/], ["praeteritum", /prateritum|preterito/],
  ["relativ", /relativ/], ["konnektoren", /konnektor|connettiv|deshalb|trotzdem|ausserdem/], ["infinitiv", /infinit|um zu\b|\bdamit\b/], ["adj", /adjektiv|aggettiv/], ["nebensatz", /nebens|subordinat|secondari|verbo (alla|in) fine|\b(weil|dass|obwohl)\b/], ["dat-akk", /dativ|akkusativ|accusativ/]];
function match(x) {
  var k = plain(x), g, t;
  if (k.trim().length < 3) return null;
  t = WK.allTopics().filter(function (n) { return [n, tp(n)].some(function (v) { v = plain(v); return v === k || (v.length > 7 && k.indexOf(v) === 0); }); })[0];
  if (t && wordsOf(t).length) return { act: "ptopic", v: t };
  g = WK.gramTopics().filter(function (n) { return plain(n.title) === k || plain(n.it) === k; })[0];
  g = g ? g.id : (GKEYS.filter(function (e) { return e[1].test(k); })[0] || [])[0];
  return g && WK.gramTopic(g) ? { act: "pgram", v: g } : null;
}
function reviewHtml(list) {
  return '<div class="revlist">' + list.map(function (x) {
    var m = match(x);
    return m ? '<button class="revitem link" data-act="' + m.act + '" data-v="' + esc(m.v) + '">' + esc(x) + " ›</button>" : '<span class="revitem">' + esc(x) + "</span>";
  }).join("") + "</div>";
}

/* ---------------- elenco ---------------- */
function homeView(skill) {
  var h = WK.topbar(tr("tab." + skill), tr("pf." + skill + ".sub"), { back: false }), k = skill === "schreiben" ? "s" : "p";
  var wait = WK.need("aufgaben");
  h += '<details class="setgroup" data-g="info' + k + '"' + (runsOf(skill).length ? "" : " open") + "><summary>" + tr("pf.info.s") + '</summary><div class="setgroup-body"><p class="setnote">' + tr("pf.info." + k + "1") + '</p><p class="setnote">' + tr("pf.info." + k + "2") + "</p></div></details>";
  h += statsHtml(skill, false);
  var past = runsOf(skill).slice().sort(function (a, b) { return b.at - a.at; });
  if (past.length) h += '<div class="runhead"><h2 class="section-h">' + tr("pf.past") + '</h2><button class="linkbtn" data-act="go" data-v="' + skill + '/alle">' + tr("pf.a.see", { n: past.length }) + '</button></div><div class="exlist">' + past.slice(0, 3).map(function (r) { return runRow(r, skill); }).join("") + "</div>";
  if (wait && !S().own.length) return h + wait;
  var dr = Object.keys(drafts(skill)).map(function (key) { return { u: unit(skill, key), d: drafts(skill)[key] }; }).filter(function (x) { return x.u; }).sort(function (a, b) { return b.d.at - a.d.at; })[0];
  if (dr) h += '<button class="moditem solo" style="--c:var(--c-' + skill + ')" data-act="go" data-v="' + skill + "/" + (skill === "schreiben" ? "room/" : "t/") + esc(dr.u.key) + '"><em>' + tr("home.resume") + "</em><span><b>" + esc(dr.u.title) + "</b><small>" + esc(groupName(dr.u.type, skill)) + " · " + tr("pf.draft") + (dr.d.sec ? " · " + tr("pf.min", { n: minutes(dr.d.sec) }) : "") + "</small></span></button>";
  if (past.length) h += '<h2 class="section-h">' + tr("pf.a.go") + "</h2>";
  h += '<div class="grouplist" style="--c:var(--c-' + skill + ')">' + [1, 2, 3, "k"].map(function (g) {
    var n = units(skill, g).length;
    return '<button class="groupbox' + (g === "k" ? " full" : "") + '" data-act="go" data-v="' + skill + "/g/" + g + '"><span class="gnum">' + (g === "k" ? "1–3" : g) + "</span><span><b>" + groupName(g, skill) + "</b><small>" + (g === "k" ? (skill === "schreiben" ? tr("pf.gk.sp", { n: 60 }) : tr("pf.gk.pp")) : sub(g, skill)) + "</small></span><i>" + tr("pf.n", { n: n }) + "</i></button>";
  }).join("") + "</div>";
  return h + '<button class="btn ghost block" style="margin-top:14px" data-act="pown" data-v="' + skill + '" data-id="">' + tr("pf.own.add") + "</button>";
}
/* ---------------- tutte le prove svolte ---------------- */
var allG = "";     // filtro: "" = tutte, "1" | "2" | "3" | "k"
function runRow(r, skill) {
  var g = grade(r), done = r.parts.filter(function (p) { return p.ev; }).length, n = r.parts.length, fix = r.parts.some(function (p) { return p.fix; });
  return '<button class="exrow runrow" data-act="go" data-v="' + skill + "/run/" + r.id + '"><span class="extxt"><b>' + esc(r.title) + "</b><small>" + esc([groupName(r.type, skill), fmtDay(r.at), r.sec ? tr("pf.min", { n: minutes(r.sec) }) : ""].filter(Boolean).join(" · ")) + '</small><span class="epmeta">' +
    (!done ? '<span class="pill part">' + tr("pf.a.wait") + "</span>" : done < n ? '<span class="pill part">' + tr("pf.a.some", { n: done, m: n }) + "</span>" : '<span class="pill ok">' + tr("pf.a.ok") + "</span>") + (fix ? '<span class="pill">' + tr("pf.a.fix") + "</span>" : "") +
    '</span></span><span class="rungrade">' + (g == null ? "–" : fmtG(g) + "<small>/10</small>") + '</span><span class="exgo">' + icons.next + "</span></button>";
}
function allView(skill) {
  var all = runsOf(skill).slice().sort(function (a, b) { return b.at - a.at; }), kinds = ["1", "2", "3", "k"].filter(function (k) { return all.some(function (r) { return String(r.type) === k; }); });
  WK.need("aufgaben");
  if (kinds.indexOf(allG) === -1) allG = "";
  var list = all.filter(function (r) { return !allG || String(r.type) === allG; });
  var h = WK.topbar(tr("pf.past"), all.length ? tr("pf.a.n", { n: all.length }) : "");
  if (!all.length) return h + '<div class="empty"><strong>' + tr("pf.a.none") + "</strong><p>" + tr("pf.a.none.p") + '</p><button class="btn ghost" data-act="go" data-v="' + skill + '">' + tr("pf.a.go") + "</button></div>";
  if (kinds.length > 1) h += '<div class="chiprow" role="group" aria-label="' + tr("pf.a.filter") + '">' + [""].concat(kinds).map(function (k) {
    var n = all.filter(function (r) { return !k || String(r.type) === k; }).length;
    return '<button class="chip ' + (allG === k ? "on" : "") + '" aria-pressed="' + (allG === k) + '" data-act="pallg" data-v="' + k + '">' + (k ? (k === "k" ? tr("pf.a.full") : "Aufgabe " + k) : tr("pf.a.all")) + ' <span class="n">' + n + "</span></button>";
  }).join("") + "</div>";
  // un titolo per ogni mese
  var month = "";
  h += '<div class="exlist">' + list.map(function (r) {
    var m = new Date(r.at).toLocaleDateString(WK.i18n.lang === "de" ? "de-DE" : "it-IT", { month: "long", year: "numeric" }), t = m !== month ? '<h2 class="runmonth">' + m + "</h2>" : "";
    month = m;
    return t + runRow(r, skill);
  }).join("") + "</div>";
  return h;
}
A.pallg = function (k) { allG = k || ""; WK.render(true); };
function groupView(skill, g) {
  var h = WK.topbar(groupName(g, skill), g === "k" ? (skill === "schreiben" ? tr("pf.gk.sp", { n: 60 }) : tr("pf.gk.pp")) : sub(g, skill)), wait = WK.need("aufgaben");
  var list = units(skill, g);
  if (wait && !list.length) return h + wait;
  if (!list.length) return h + '<div class="empty"><p>' + tr("pf.empty") + "</p></div>";
  return h + '<div class="exlist" style="--c:var(--c-' + skill + ')">' + list.map(function (u) {
    var rs = runsOf(skill, u.key), last = rs.map(grade).filter(function (x) { return x != null; }).pop(), t = u.tasks[0];
    return '<button class="exrow taskrow" data-act="go" data-v="' + skill + "/t/" + esc(u.key) + '"><span class="extxt"><b>' + esc(u.title) + "</b><small>" + esc(u.type === "k" ? u.tasks.map(function (x) { return x.title; }).join(" · ") : t.kind || "") + '</small><span class="epmeta">' + diffHtml(unitDiff(u)) + '<span class="pill">' + tr("pf.min", { n: u.min }) + "</span>" + (skill === "schreiben" && u.type !== "k" ? '<span class="pill">' + tr("pf.words", { n: t.words }) + "</span>" : "") +
      (t.own ? '<span class="pill">' + tr("pf.own.mine") + "</span>" : "") + (drafts(skill)[u.key] ? '<span class="pill part">' + tr("pf.draft") + "</span>" : "") + (rs.length ? '<span class="pill ok">' + tr("pf.done", { n: rs.length }) + (last != null ? " · " + tr("pf.last", { x: fmtG(last) }) : "") + "</span>" : "") + '</span></span><span class="exgo">' + icons.next + "</span></button>";
  }).join("") + "</div>";
}

/* ---------------- pagina introduttiva ---------------- */
var ask = null;
function pastHtml(skill, u) {
  var rs = runsOf(skill, u.key).slice().reverse();
  if (!rs.length) return '<p class="setnote">' + tr("pf.past0") + "</p>";
  return rs.map(function (r) { var g = grade(r); return '<button class="rowlink" data-act="go" data-v="' + skill + "/run/" + r.id + '"><span>' + fmtDay(r.at) + "</span><small>" + (r.sec ? tr("pf.min", { n: minutes(r.sec) }) + " · " : "") + (g == null ? tr("pf.d.eval") + ": –" : "<b>" + fmtG(g) + "/10</b>") + " ›</small></button>"; }).join("") +
    (rs.length > 1 ? '<button class="btn ghost block" data-act="go" data-v="' + skill + "/cmp/" + rs[1].id + "/" + rs[0].id + '">' + tr("pf.c.title") + "</button>" : '<p class="setnote">' + tr("pf.c.need") + "</p>");
}
function introView(skill, key) {
  var u = unit(skill, key), wait = WK.need("aufgaben");
  if (!u) return WK.topbar(tr("tab." + skill), "") + (wait || '<div class="empty"><p>' + tr("pf.empty") + "</p></div>");
  WK.need("grammatik");
  var k = u.type === "k", t = u.tasks[0], d = drafts(skill)[key], sp = skill === "sprechen";
  var h = WK.topbar(u.title, groupName(u.type, skill) + (k ? "" : " · " + sub(u.type, skill)));
  h += '<div class="epmeta" style="margin:4px 0 14px">' + diffHtml(unitDiff(u)) + '<span class="pill">' + tr("pf.min", { n: u.min }) + "</span>" + (!sp ? '<span class="pill">' + tr("pf.words", { n: u.tasks.reduce(function (s, x) { return s + (x.words || 0); }, 0) }) + "</span>" : "") + (t.own ? '<span class="pill">' + tr("pf.own.mine") + "</span>" : "") + "</div>";
  h += u.tasks.map(function (x) {
    return '<section class="panel task" style="--c:var(--c-' + skill + ')"><h3>' + (k ? "Aufgabe " + x.type + " · " + esc(x.title) : tr("pf.task")) + "</h3>" + (x.kind ? '<p class="kind">' + esc(x.kind) + "</p>" : "") + textHtml(x) + "</section>";
  }).join("");
  var prep = prepHtml(uniq(u.tasks.map(function (x) { return x.topics; })), uniq(u.tasks.map(function (x) { return x.gram; })));
  if (prep) h += '<section class="panel"><h3>' + tr("pf.prep") + "</h3><p>" + tr("pf.prep.h") + "</p>" + prep + "</section>";
  h += u.tasks.map(function (x) { return hintsHtml(skill[0] === "s" && !sp ? "s" + x.type : "p" + x.type); }).join("");
  h += sp ? speakHtml(u) : '<div class="startbox"><button class="btn block big" data-act="proom" data-v="' + esc(key) + '">' + tr(d ? "pf.resume" : "pf.start") + (d ? " · " + tr("pf.min", { n: minutes(d.sec) }) : "") + '</button><p class="setnote">' + tr("pf.start.h") + "</p>" + (d ? '<button class="linkbtn" data-act="prestart" data-v="' + esc(key) + '">' + tr(ask === "re" ? "pf.restart.q" : "pf.restart") + "</button>" : "") + "</div>";
  h += '<h2 class="section-h">' + tr("pf.past") + "</h2>" + pastHtml(skill, u);
  if (t.own) h += '<div class="detail-actions"><button class="tinybtn" data-act="pown" data-v="' + skill + '" data-id="' + esc(t.id) + '">' + icons.pencil + " " + tr("ok.edit") + '</button><button class="tinybtn danger" data-act="powndel" data-id="' + esc(t.id) + '">' + icons.trash + " " + tr(ask === "own" ? "pf.d.delq" : "ok.delete") + "</button></div>";
  return h;
}

/* ---------------- Schreiben: la camera ---------------- */
var room = null;    // { u, d (bozza), last (ms), iv, dirty }
function draftOf(key) { return S().drafts[key] = S().drafts[key] || { sec: 0, texts: {}, cur: 0, at: Date.now() }; }
A.proom = function (key) { WK.pauseAudio(); WK.go("schreiben/room/" + key); };
A.prestart = function (key) { if (ask !== "re") { ask = "re"; WK.render(true); return; } ask = null; delete S().drafts[key]; save(); WK.render(true); };
function clock(sec) { var s = Math.abs(Math.floor(sec)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
function roomView(key) {
  var u = unit("schreiben", key), wait = WK.need("aufgaben");
  if (!u) return WK.topbar("Schreiben", "") + (wait || '<div class="empty"><p>' + tr("pf.empty") + "</p></div>");
  if (!room || room.u.key !== key) room = { u: u, d: draftOf(key), last: 0 };
  var d = room.d, t = u.tasks[d.cur] || u.tasks[0];
  var h = '<div class="room" id="room" style="--c:var(--c-schreiben)"><header class="roomhead"><button class="tinybtn" data-act="back">' + tr("pf.r.pause") + '</button><div class="rtime" id="rTime" role="timer"><b></b><small></small></div><div class="rwords" id="rWords"><b></b><small></small></div><button class="btn" data-act="pfinish">' + tr("pf.r.finish") + '</button><span class="rbar"><i id="rBar"></i></span></header>';
  if (u.tasks.length > 1) h += '<div class="seg three rtabs" role="tablist">' + u.tasks.map(function (x, i) { return '<button role="tab" aria-selected="' + (i === d.cur) + '" class="' + (i === d.cur ? "on" : "") + '" data-act="ptab" data-v="' + i + '">Aufgabe ' + x.type + '<small id="rTab' + i + '"></small></button>'; }).join("") + "</div>";
  h += '<div class="roombody"><section class="roomtask" tabindex="0" aria-label="' + tr("pf.task") + '"><h3>' + esc(t.title) + "</h3>" + textHtml(t) + '</section><section class="roomwrite"><textarea id="rText" lang="de" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="sentences" placeholder="' + tr("pf.r.ph") + '" aria-label="' + tr("pf.d.text") + '">' + esc(d.texts[t.id] || "") + '</textarea><div class="umlauts">' + UML.map(function (c) { return '<button data-act="puml" data-v="' + c + '">' + c + "</button>"; }).join("") + "</div></section></div></div>";
  return h;
}
function paintRoom() {
  if (!room || !el("rTime")) return;
  var d = room.d, left = room.u.min * 60 - d.sec, t = room.u.tasks[d.cur], i = el("rText"), n = words(i ? i.value : d.texts[t.id]);
  el("rTime").className = "rtime" + (left < 0 ? " over" : left <= 300 ? " soon" : "");
  WK.$("b", el("rTime")).textContent = (left < 0 ? "+" : "") + clock(left < 0 ? left : Math.ceil(left));
  WK.$("small", el("rTime")).textContent = tr(left < 0 ? "pf.r.over" : "pf.r.left");
  el("rWords").className = "rwords" + (n >= t.words ? " ok" : "");
  WK.$("b", el("rWords")).textContent = n + "/" + t.words;
  WK.$("small", el("rWords")).textContent = tr("pf.r.words");
  el("rBar").style.width = Math.min(100, d.sec / (room.u.min * 60) * 100) + "%";
  room.u.tasks.forEach(function (x, k) { var b = el("rTab" + k); if (b) b.textContent = (k === d.cur ? n : words(d.texts[x.id])) + "/" + x.words; });
}
function keepText() {
  var i = el("rText"); if (!room || !i) return;
  room.d.texts[room.u.tasks[room.d.cur].id] = i.value;
  room.d.at = Date.now();
}
function tick() {
  if (!room) return;
  var now = Date.now();
  // conta solo il tempo passato davvero in questa pagina
  if (document.visibilityState === "visible" && room.last) {
    var before = room.d.sec, lim = room.u.min * 60;
    room.d.sec = Math.round((before + Math.min(3, (now - room.last) / 1000)) * 100) / 100;
    if (before < lim && room.d.sec >= lim) WK.toast(tr("pf.r.up"), 6000);
    if (Math.floor(room.d.sec / 5) !== Math.floor(before / 5)) { keepText(); save(); }
  }
  room.last = document.visibilityState === "visible" ? now : 0;
  paintRoom();
}
// la camera occupa lo spazio che resta sopra la tastiera del telefono
function fit() {
  var r = el("room"), v = window.visualViewport;
  if (!r) return;
  r.style.height = (v ? v.height : window.innerHeight) + "px";
  r.style.transform = v && v.offsetTop ? "translateY(" + v.offsetTop + "px)" : "";
  r.classList.toggle("kbd", !!v && v.height < window.screen.height * 0.62 && v.width < 760);
}
if (window.visualViewport) ["resize", "scroll"].forEach(function (ev) { window.visualViewport.addEventListener(ev, fit); });
window.addEventListener("resize", fit);
document.addEventListener("input", function (e) { if (e.target.id === "rText") { keepText(); room.dirty = true; clearTimeout(room.t); room.t = setTimeout(save, 700); paintRoom(); } });
["pagehide", "visibilitychange"].forEach(function (ev) { window.addEventListener(ev, function () { if (room) { if (document.visibilityState === "hidden" || ev === "pagehide") { keepText(); save(); room.last = 0; } else room.last = Date.now(); } }); });
function enterRoom() {
  fit(); paintRoom();
  room.last = Date.now();
  if (!room.iv) room.iv = setInterval(tick, 1000);
}
function leaveRoom(silent) {
  if (!room) return;
  if (!silent) {
    keepText();
    // aperta e chiusa senza scrivere nulla: niente bozza vuota in giro
    if (!room.d.sec || (room.d.sec < 10 && !Object.keys(room.d.texts).some(function (k) { return words(room.d.texts[k]); }))) delete S().drafts[room.u.key];
    else WK.toast(tr("pf.r.paused"));
    save();
  }
  clearInterval(room.iv); clearTimeout(room.t); room = null;
}
WK.busy.push(function () { return !!room; });
WK.busy.push(function () { return ["pfPaste", "pfCorr", "pfFix", "hJson", "mkQ"].some(function (id) { var i = el(id); return i && i.value.trim() && i.value !== i.defaultValue; }); });
Object.assign(A, {
  puml: function (v) { var i = el("rText"); if (i) WK.insertAt(i, v); },
  ptab: function (i) { keepText(); room.d.cur = +i; save(); WK.render(true); el("rText").focus({ preventScroll: true }); },
  pfinish: function () {
    keepText(); save();
    var d = room.d, empty = room.u.tasks.filter(function (t) { return !words(d.texts[t.id]); }).length;
    if (empty === room.u.tasks.length) { WK.toast(tr("pf.r.empty")); return; }
    WK.openSheet(WK.sheetHead(tr("pf.r.q")) + room.u.tasks.map(function (t) { return "<p style=\"margin:0 0 6px\">" + (room.u.tasks.length > 1 ? "<b>Aufgabe " + t.type + ":</b> " : "") + tr("pf.r.sum", { w: words(d.texts[t.id]), m: t.words, t: clock(d.sec) }) + "</p>"; }).join("") + (empty ? '<p class="bkstatus warn">' + tr("pf.r.few") + "</p>" : "") + '<p class="setnote">' + tr("pf.r.qp") + '</p><div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("pf.r.stay") + '</button><button class="btn" data-act="pdone">' + tr("pf.r.go") + "</button></div>");
  },
  pdone: function () {
    if (!room) return;
    keepText();
    var u = room.u, d = room.d;
    var r = { id: newId(), skill: "schreiben", key: u.key, type: u.type, title: u.title, at: Date.now(), sec: Math.round(d.sec), lim: u.min, parts: u.tasks.map(function (t) { return part(t, d.texts[t.id]); }) };
    S().runs.push(r); delete S().drafts[u.key];
    leaveRoom(true); save();
    WK.markStreakActivity();
    WK.go("schreiben/run/" + r.id, { replace: true });
  }
});
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function part(t, text) { var p = { task: t.id, type: t.type, title: t.title }; if (text != null) { p.text = text.trim(); p.words = words(text); p.min = t.words; } if (t.own) p.src = { text: t.text, kind: t.kind }; return p; }

/* ---------------- la richiesta per l'IA ---------------- */
function blockTemplate(r, text) {
  return [OPEN, tr("ai.b.date") + ": " + new Date(r.at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }), tr("ai.b.time") + ": " + (r.sec ? minutes(r.sec) + " min" : "–"), tr("ai.b.grade") + ": " + tr("ai.b.gx"),
    tr("ai.b.review") + ":", tr("ai.b.item"), tr("ai.b.good") + ":", tr("ai.b.item"), tr("ai.b.tips") + ":", tr("ai.b.item")].concat(text ? [tr("ai.b.fix") + ":", tr("ai.b.fixx")] : [], CLOSE).join("\n");
}
function topicList() { return tr("ai.topics") + "\n" + WK.gramTopics().map(function (g) { return g.title; }).concat(WK.allTopics().map(tp)).join(" · "); }
function head(k, body) { return "## " + tr("ai.h." + k) + "\n" + body; }
function taskOf(p) { return task(p.task) || Object.assign({ type: p.type, title: p.title, words: p.min }, p.src || {}); }
function writePrompt(r, i) {
  var p = r.parts[i], t = taskOf(p), out = [];
  if (i === 0) out.push(tr("ai.s.intro") + (r.parts.length > 1 ? "\n" + tr("ai.s.full") : "")); else out.push(tr("ai.s.next", { n: p.type }));
  out.push(head("task", "Aufgabe " + p.type + (t.kind ? " · " + t.kind : "") + "\n" + textPlain(t)));
  out.push(head("data", tr("ai.data", { d: fmtDay(r.at), t: tr("pf.min", { n: minutes(r.sec) }), l: tr("pf.min", { n: r.lim }), w: p.words, m: p.min })));
  out.push(head("text", p.text || "–"), head("todo", tr("ai.s.todo")), topicList(), blockTemplate(r, true));
  return out.join("\n\n");
}
function points(t) { return t.slides ? t.slides.map(function (s, i) { return { t: tr("pf.s.slide", { n: i + 1 }) + " · " + s[0] }; }) : [].concat.apply([], (t.text || []).filter(function (b) { return b.ul; }).map(function (b) { return b.ul.map(function (x) { return { t: x }; }); })); }
function notesPlain(t) {
  var n = (S().notes[t.id] || {}).v || [], ps = points(t);
  return n.map(function (x, i) { return x && x.trim() ? "- " + (ps[i] ? ps[i].t + ": " : "") + x.trim() : ""; }).filter(Boolean).join("\n");
}
function speakPrompt(u) {
  var out = [tr("ai.p.intro")];
  u.tasks.forEach(function (t) {
    out.push(head("task", "Aufgabe " + t.type + (t.kind ? " · " + t.kind : "") + "\n" + textPlain(t) + "\n\n→ " + tr("ai.p." + t.type)));
    var n = notesPlain(t); if (n) out.push(head("notes", n));
  });
  out.push(head("todo", tr("ai.p.todo")), topicList(), blockTemplate({ at: Date.now(), sec: (S().talks[u.key] || {}).sec || 0 }), tr("ai.p.go"));
  return out.join("\n\n");
}
// solo il testo corretto: per le prove valutate prima che l'app lo chiedesse
function fixPrompt(p) { return tr("ai.fix") + "\n\n" + head("text", p.text); }
A.pfixcopy = function (i, id) { var r = run(id); if (r) WK.copyText(fixPrompt(r.parts[+i])); };
A.pcopy = function (i, id) { var r = run(id); if (r) WK.copyText(writePrompt(r, +i)); };
A.pscopy = function (key) { saveSpeak(); WK.copyText(speakPrompt(unit("sprechen", key))); };

/* ---------------- leggere la valutazione incollata ---------------- */
var LAB = {
  date: /^(data( di esecuzione)?|datum)$/, time: /^(tempo( impiegato)?|benotigte zeit|zeit)$/, grade: /^(valutazione|voto|bewertung|note|punteggio)$/,
  review: /^(da rivedere|argomenti da rivedere|zu wiederholen|wiederholen)$/, good: /^(sapute bene|cose sapute bene|lo sai bene|das kann ich gut|das kannst du gut|gut gekonnt)$/, tips: /^(consigli( di miglioramento)?|come migliorare|tipps)$/
};
var FIXLAB = /^(testo corretto|il mio testo corretto|korrigierter text|mein korrigierter text)$/;
// toglie i segni che l'IA aggiunge da sola: riquadri di codice, grassetti, parole cancellate, virgolette attorno a tutto
function cleanFix(s) {
  s = String(s || "").replace(/\r/g, "").split(CLOSE)[0].replace(/^\s*```.*$/gm, "").replace(/~~[^~\n]*~~ ?/g, "").replace(/\*\*|__|~~/g, "").replace(/^[ \t]*>[ \t]?/gm, "").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  return /^\([^()]*\)$/.test(s) || /^[–…-]?$/.test(s) ? "" : s.slice(0, 12000);
}
function parseEval(raw) {
  raw = String(raw || "").replace(/\r/g, "");
  var a = raw.lastIndexOf(OPEN), body = raw, rest = "";
  if (a !== -1) { var z = raw.indexOf(CLOSE, a); body = raw.slice(a + OPEN.length, z === -1 ? undefined : z); rest = raw.slice(0, a).replace(/```\w*\s*$/, "").trim(); }
  var ev = { grade: null, review: [], good: [], tips: [] }, cur = null, fix = null;
  function put(k, v) {
    v = v.replace(/^[\s>*•–—-]+(?=\S)|^\d+[.)]\s+/g, "").replace(/[*`_]+/g, "").trim();
    if (!v || /^[(\[].*[)\]]$/.test(v) || /^(–|-|…)$/.test(v)) return;       // segnaposto non compilati
    if (k === "grade") {
      // "7,5/10", "7 su 10", "7.5 (gut)"; il modello non compilato "(numero)/10" non è un voto
      var m = /(\d{1,2}(?:[.,]\d+)?)\s*(?:\/|su|von)\s*10\b/i.exec(v) || (/(\/|su|von)\s*10\b/i.test(v) ? null : /(\d{1,2}(?:[.,]\d+)?)/.exec(v)), n = m && parseFloat(m[1].replace(",", "."));
      if (m && n >= 0 && n <= 10) ev.grade = Math.round(n * 10) / 10;
    }
    else if (k === "date" || k === "time") ev[k] = v.slice(0, 40);
    else if (ev[k].length < 15) ev[k].push(v.slice(0, 400));
  }
  body.split("\n").forEach(function (l) {
    // il testo corretto è l'ultima voce: da qui in poi le righe restano come sono, anche se sembrano etichette
    if (fix) { fix.push(l); return; }
    var clean = l.replace(/[*`#_>]+/g, "").trim(), c = clean.indexOf(":"), name = WK.fold(c === -1 ? clean : clean.slice(0, c)).replace(/^[-•\s]+/, "").replace(/\s*\(.*\)$/, "").trim(), k = null;
    if (FIXLAB.test(name) && (c !== -1 || cur)) { fix = [c === -1 ? "" : l.slice(l.indexOf(":") + 1).replace(/^[*_\s]+/, "")]; return; }
    Object.keys(LAB).forEach(function (x) { if (LAB[x].test(name)) k = x; });
    if (k) {
      cur = k; var v = c === -1 ? "" : clean.slice(c + 1).trim();
      if (v && ["review", "good", "tips"].indexOf(k) !== -1 && k !== "tips") v.split(/\s*[;,]\s+/).forEach(function (x) { put(k, x); }); else if (v) put(k, v);
    } else if (cur && clean && ["review", "good", "tips"].indexOf(cur) !== -1) put(cur, clean);
  });
  fix = fix ? cleanFix(fix.join("\n")) : "";
  if (ev.grade == null && !ev.review.length && !ev.good.length && !ev.tips.length) return null;
  if (a === -1 && ev.grade == null) return null;
  ev.at = Date.now();
  return { ev: ev, rest: rest, fix: fix };
}
WK._parseEval = parseEval;

/* ---------------- testo corretto: differenze parola per parola ---------------- */
// ogni pezzo ha lo spazio che lo precede: così il testo si ricompone identico
function pieces(s) {
  var out = [], re = /(\s*)([\p{L}\p{N}]+(?:['’.\-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}])/gu, m;
  while ((m = re.exec(s))) out.push({ sp: m[1], t: m[2], k: m[2].replace(/[’‘`´]/g, "'").replace(/[„“”«»]/g, '"').replace(/[–—]/g, "-") });
  return out;
}
// → { list: [{ eq: testo } | { old, now }], n: correzioni, far: testo riscritto }
function diff(mine, fixed) {
  var a = pieces(mine), b = pieces(fixed), n = a.length, m = b.length, w = m + 1, L = new Uint16Array((n + 1) * w), i, j;
  for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) L[i * w + j] = a[i].k === b[j].k ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  var list = [], old = [], now = [], words1 = a.filter(isWord).length, kept = 0, count = 0;
  function isWord(p) { return /[\p{L}\p{N}]/u.test(p.t); }
  function text(l) { return l.map(function (p, x) { return (x ? p.sp : "") + p.t; }).join(""); }
  function flush() {
    if (!old.length && !now.length) return;
    // "Lust nächste" → "Lust, nächstes": la virgola è una correzione a parte
    if (old.length && now.length > 1 && isWord(old[0]) && !isWord(now[0])) { var c = now.shift(); list.push({ sp: c.sp, old: "", now: c.t }); count++; }
    list.push({ sp: now.length ? now[0].sp : old[0].sp.replace(/\n/g, " "), old: text(old), now: text(now) }); count++; old = []; now = [];
  }
  i = j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i].k === b[j].k) {
      flush(); if (isWord(a[i])) kept++;
      var s = b[j].sp + b[j].t, e = list[list.length - 1];
      if (e && e.eq != null) e.eq += s; else list.push({ eq: s });
      i++; j++;
    } else if (j >= m || (i < n && L[(i + 1) * w + j] >= L[i * w + j + 1])) old.push(a[i++]);
    else now.push(b[j++]);
  }
  flush();
  // una parola tolta da una parte e rimessa dall'altra è uno spostamento: una correzione sola
  list.forEach(function (x) {
    if (x.eq != null || x.now) return;
    var y = list.filter(function (z) { return z.eq == null && !z.old && !z.moved && z.now.toLowerCase() === x.old.toLowerCase(); })[0];
    if (y) { y.moved = true; count--; }
  });
  return { list: list, n: count, far: words1 > 8 && kept / Math.max(words1, b.filter(isWord).length) < 0.4 };
}
function fixHtml(d) {
  return d.list.map(function (x) {
    if (x.eq != null) return esc(x.eq);
    // parola di troppo: resta visibile, barrata; altrimenti in grassetto quella giusta, con la tua a richiesta
    if (!x.now) return esc(x.sp) + '<s class="fxdel"><span class="sr">' + tr("pf.f.del") + ": </span>" + esc(x.old) + "</s>";
    return esc(x.sp) + '<span role="button" tabindex="0" class="fx' + (showOld ? " on" : "") + '" aria-expanded="' + showOld + '"><s>' + (x.old ? '<span class="sr">' + tr("pf.f.was", { x: "" }) + "</span>" + esc(x.old) : '<i>' + tr(x.moved ? "pf.f.moved" : "pf.f.add") + "</i>") + "</s><b>" + esc(x.now) + "</b></span>";
  }).join("");
}
// il minimo per rileggere una risposta dell'IA senza asterischi e cancelletti
function mdHtml(s) {
  return esc(s).replace(/^\s*```.*$/gm, "").replace(/^#{1,6}\s+(.+)$/gm, "<b>$1</b>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/^(\s*)[*-]\s+/gm, "$1• ").replace(/^\s*(-{3,}|\*{3,})\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}
var side = "ok", showOld = false;    // ok = testo corretto, mine = il tuo
function textPanel(p, t, id) {
  var task = '<details class="inl"><summary>' + tr("pf.task") + "</summary>" + textHtml(t) + "</details>", mine = '<div class="mytext" lang="de">' + (p.text ? esc(p.text) : "–") + "</div>";
  if (!p.fix) return '<section class="panel"><h3>' + tr("pf.d.text") + " · " + p.words + "/" + p.min + "</h3>" + mine + task + "</section>";
  var d = diff(p.text || "", p.fix), ok = side === "ok";
  var h = '<section class="panel"><div class="seg two" role="tablist">' + ["ok", "mine"].map(function (k) { return '<button role="tab" aria-selected="' + (side === k) + '" class="' + (side === k ? "on" : "") + '" data-act="pside" data-v="' + k + '">' + tr("pf.f." + k) + (k === "mine" ? " · " + p.words + "/" + p.min : "") + "</button>"; }).join("") + "</div>";
  if (!ok) return h + mine + task + "</section>";
  if (d.far) h += '<p class="fxhead">' + tr("pf.f.far") + '</p><div class="mytext" lang="de">' + esc(p.fix) + "</div>";
  else h += '<p class="fxhead">' + (d.n ? "<b>" + tr("pf.f.n", { n: d.n }) + ".</b> " + tr("pf.f.h") : tr("pf.f.0")) + '</p><div class="mytext fxtext" lang="de">' + fixHtml(d) + "</div>";
  return h + '<div class="fxfoot">' + (d.n && !d.far ? '<button class="linkbtn" data-act="pfxall">' + tr(showOld ? "pf.f.none" : "pf.f.all") + "</button>" : "") + '<button class="linkbtn" data-act="pfixdel" data-id="' + id + '">' + tr(ask === "fix" ? "pf.d.delq" : "pf.f.drop") + "</button></div>" + task + "</section>";
}
Object.assign(A, {
  pside: function (k) { side = k; WK.render(true); },
  pfxall: function () { showOld = !showOld; WK.render(true); },
  pfixdel: function (v, id) { if (ask !== "fix") { ask = "fix"; WK.render(true); return; } ask = null; delete run(id).parts[partIx].fix; save(); WK.render(true); },
  pfixsave: function (v, id) {
    var raw = el("pfFix").value, p = run(id).parts[partIx], res = parseEval(raw), t = (res && res.fix) || cleanFix(raw);
    if (!t) { el("pfFix").focus(); return; }
    if (t === cleanFix(p.text) && !confirmSame) { confirmSame = true; WK.toast(tr("pf.f.same"), 6000); return; }
    confirmSame = false; p.fix = t; side = "ok"; el("pfFix").value = ""; save(); WK.toast(tr("pf.f.saved")); WK.render(true);
  }
});
var confirmSame = false;
function openFx(e) { var b = e.target.closest && e.target.closest(".fx"); if (b) b.setAttribute("aria-expanded", b.classList.toggle("on")); return !!b; }
document.addEventListener("click", openFx);
document.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && openFx(e)) e.preventDefault(); });

/* ---------------- risultati ---------------- */
var partIx = 0, manual = false;
function evalHtml(p) {
  var e = p.ev, h = "";
  [["review", "pf.d.review"], ["good", "pf.d.good"], ["tips", "pf.d.tips"]].forEach(function (x) {
    if (e[x[0]].length) h += '<div class="subh">' + tr(x[1]) + "</div>" + (x[0] === "review" ? reviewHtml(e.review) : '<ul class="evlist ' + x[0] + '">' + e[x[0]].map(function (v) { return "<li>" + esc(v) + "</li>"; }).join("") + "</ul>");
  });
  return h;
}
function manualHtml(p, id) {
  var e = p.ev || { review: [], good: [], tips: [] };
  function area(k) { return '<div class="field"><label for="pm' + k + '">' + tr("pf.d." + k) + '</label><textarea id="pm' + k + '" rows="3">' + esc(e[k].join("\n")) + "</textarea></div>"; }
  return '<div class="field"><label for="pmGrade">' + tr("pf.d.grade") + '</label><input id="pmGrade" inputmode="decimal" value="' + (e.grade == null ? "" : fmtG(e.grade)) + '" /></div><p class="setnote">' + tr("pf.d.sep") + "</p>" + area("review") + area("good") + area("tips") + '<div class="sheet-actions"><button class="btn ghost" data-act="pmanual">' + tr("ok.cancel") + '</button><button class="btn" data-act="pmsave" data-id="' + id + '">' + tr("pf.d.save") + "</button></div>";
}
function runView(skill, id) {
  var r = run(id);
  if (!r) return WK.topbar(tr("tab." + skill), "") + '<div class="empty"><p>' + tr("pf.past0") + "</p></div>";
  WK.need("aufgaben"); WK.need("grammatik");
  if (partIx >= r.parts.length) partIx = 0;
  var p = r.parts[partIx], g = grade(r), over = r.lim && r.sec > r.lim * 60 ? r.sec - r.lim * 60 : 0, full = r.parts.length > 1, sp = skill === "sprechen", t = taskOf(p);
  var h = WK.topbar(r.title, groupName(r.type, skill));
  h += '<section class="runhero" style="--c:var(--c-' + skill + ')"><div class="bigg">' + (g == null ? "–" : fmtG(g)) + "<small>/10</small></div><div><b>" + (g == null && !r.parts.some(function (x) { return x.ev; }) ? tr("pf.d.title") : full ? tr("pf.d.total") : tr("pf.d.eval")) + "</b>" + (full ? "<p>" + tr("pf.d.total.h") + "</p>" : "") + "<p>" + tr("pf.d.date") + ": " + fmtDay(r.at) + (r.sec ? "<br>" + tr("pf.d.time") + ": " + clock(r.sec) + (r.lim ? " / " + r.lim + ":00" : "") : "") + (over ? "<br>" + tr("pf.d.extra", { x: clock(over) }) : "") + "</p></div></section>";
  if (full) h += '<div class="seg three" role="tablist" style="margin-top:14px">' + r.parts.map(function (x, i) { return '<button role="tab" aria-selected="' + (i === partIx) + '" class="' + (i === partIx ? "on" : "") + '" data-act="ppart" data-v="' + i + '">Aufgabe ' + x.type + (x.ev && x.ev.grade != null ? " · " + fmtG(x.ev.grade) : "") + "</button>"; }).join("") + "</div>";
  if (!sp) {
    // prima il testo (quello corretto, se c'è), poi la valutazione
    h += textPanel(p, t, id);
    if (p.ev && !manual) h += '<section class="panel"><h3>' + tr("pf.d.eval") + (full && p.ev.grade != null ? " · " + fmtG(p.ev.grade) + "/10" : "") + "</h3>" + evalHtml(p) + '<button class="linkbtn" data-act="pmanual">' + tr("ok.edit") + "</button></section>";
    if (p.text && !p.ev) h += '<section class="panel accent" style="--c:var(--c-schreiben)"><p>' + tr("pf.d.copy.h") + (partIx ? " " + tr("pf.d.copy.next") : "") + '</p><button class="btn block" data-act="pcopy" data-v="' + partIx + '" data-id="' + id + '">' + icons.copy + " " + tr("pf.d.copy") + "</button></section>";
    if (p.text && p.ev && !p.fix && !manual) h += '<section class="panel accent" style="--c:var(--c-schreiben)"><h3>' + tr("pf.f.miss") + "</h3><p>" + tr("pf.f.miss.p") + '</p><button class="btn block" data-act="pfixcopy" data-v="' + partIx + '" data-id="' + id + '">' + icons.copy + " " + tr("pf.f.copy") + '</button><textarea class="bigpaste" id="pfFix" lang="de" placeholder="' + tr("pf.f.ph") + '" aria-label="' + tr("pf.f.ph") + '"></textarea><button class="btn ghost block" data-act="pfixsave" data-id="' + id + '">' + tr("pf.f.save") + "</button></section>";
  } else {
    if (p.ev && !manual) h += '<section class="panel"><h3>' + tr("pf.d.eval") + (full && p.ev.grade != null ? " · " + fmtG(p.ev.grade) + "/10" : "") + "</h3>" + evalHtml(p) + '<button class="linkbtn" data-act="pmanual">' + tr("ok.edit") + "</button></section>";
    if (r.notes) h += '<section class="panel"><h3>' + tr("pf.d.notes") + '</h3><div class="mytext">' + esc(r.notes) + "</div></section>";
    if (r.trans) h += '<section class="panel"><div class="panelh"><h3>' + tr("pf.s.trans") + '</h3><button class="tinybtn" data-act="pcopytx" data-v="trans" data-id="' + id + '">' + icons.copy + " " + tr("ok.copy") + '</button></div><div class="mytext long">' + esc(r.trans) + "</div></section>";
    if (r.recap) h += '<section class="panel"><div class="panelh"><h3>' + tr("pf.s.recap") + '</h3><button class="tinybtn" data-act="pcopytx" data-v="recap" data-id="' + id + '">' + icons.copy + " " + tr("ok.copy") + '</button></div><div class="mytext long">' + esc(r.recap) + "</div></section>";
  }
  if (manual) h += '<section class="panel"><h3>' + tr("pf.d.manual") + "</h3>" + manualHtml(p, id) + "</section>";
  else if (!p.ev && (sp || p.text)) h += '<section class="panel"><h3>' + tr("pf.d.paste") + '</h3><textarea class="bigpaste" id="pfPaste" placeholder="' + OPEN + "&#10;…&#10;" + CLOSE + '" aria-label="' + tr("pf.d.paste") + '"></textarea><button class="btn block" data-act="peval" data-id="' + id + '">' + tr("pf.d.save") + '</button><button class="linkbtn" data-act="pmanual">' + tr("pf.d.manual") + "</button></section>";
  if (!sp && p.text && p.corr) h += '<section class="panel"><details class="inl"><summary>' + tr("pf.f.why") + '</summary><div class="mytext">' + mdHtml(p.corr) + '</div><button class="linkbtn" data-act="pcorrdel" data-id="' + id + '">' + tr("ok.delete") + "</button></details></section>";
  else if (!sp && p.text && p.ev) h += '<section class="panel"><details class="inl"><summary>' + tr("pf.f.why.add") + "</summary><p class=\"setnote\">" + tr("pf.d.corr.h") + '</p><textarea class="bigpaste" id="pfCorr" aria-label="' + tr("pf.f.why") + '"></textarea><button class="btn ghost block" data-act="pcorr" data-id="' + id + '">' + tr("ok.save") + "</button></details></section>";
  var others = runsOf(skill, r.key).filter(function (x) { return x.id !== id; });
  h += '<section class="panel"><h3>' + tr("pf.c.title") + "</h3>" + (others.length ? others.slice().reverse().map(function (x) { var pair = x.at < r.at ? [x.id, id] : [id, x.id]; return '<button class="rowlink" data-act="go" data-v="' + skill + "/cmp/" + pair.join("/") + '"><span>' + tr("pf.c.with") + " " + fmtDay(x.at) + "</span><small>" + fmtG(grade(x)) + "/10 ›</small></button>"; }).join("") : "<p>" + tr("pf.c.need") + "</p>") + "</section>";
  h += '<div class="detail-actions">' + (unit(skill, r.key) ? '<button class="tinybtn" data-act="go" data-v="' + skill + "/t/" + esc(r.key) + '">' + tr("pf.d.redo") + "</button>" : "") + (!sp && p.text && p.ev ? '<button class="tinybtn" data-act="pcopy" data-v="' + partIx + '" data-id="' + id + '">' + icons.copy + " " + tr("pf.f.again") + "</button>" : "") + '<button class="tinybtn danger" data-act="prundel" data-id="' + id + '">' + icons.trash + " " + tr(ask === "run" ? "pf.d.delq" : "pf.d.del") + "</button></div>";
  return h;
}
function cmpView(skill, a, b) {
  var x = run(a), y = run(b), h = WK.topbar(tr("pf.c.title"), x ? x.title : "");
  if (!x || !y) return h + '<div class="empty"><p>' + tr("pf.c.need") + "</p></div>";
  function col(r) { return '<div class="cmpcol"><b>' + fmtDay(r.at) + '</b><div class="bigg">' + fmtG(grade(r)) + "<small>/10</small></div><small>" + (r.sec ? tr("pf.d.time") + ": " + clock(r.sec) : "") + "</small></div>"; }
  h += '<div class="cmp">' + col(x) + col(y) + "</div>";
  function revs(r) { return uniq(r.parts.map(function (p) { return p.ev && p.ev.review; })); }
  var ra = revs(x), rb = revs(y), fb = rb.map(WK.fold);
  if (x.parts.some(function (p) { return p.ev; }) && y.parts.some(function (p) { return p.ev; })) {
    var gone = ra.filter(function (v) { return fb.indexOf(WK.fold(v)) === -1; });
    if (gone.length) h += '<div class="subh">' + tr("pf.c.solved") + '</div><ul class="evlist good">' + gone.map(function (v) { return "<li>" + esc(v) + "</li>"; }).join("") + "</ul>";
    if (rb.length) h += '<div class="subh">' + tr("pf.c.still") + "</div>" + reviewHtml(rb);
  }
  y.parts.forEach(function (p, i) {
    var q = x.parts[i];
    if (y.parts.length > 1) h += '<h2 class="section-h">Aufgabe ' + p.type + "</h2>";
    if (skill === "schreiben") h += '<div class="cmp text">' + [[x, q], [y, p]].map(function (z) { return '<div class="cmpcol"><small>' + fmtDay(z[0].at) + " · " + (z[1] ? z[1].words : 0) + " " + tr("pf.r.words") + '</small><div class="mytext" lang="de">' + esc((z[1] && z[1].text) || "–") + "</div></div>"; }).join("") + "</div>";
  });
  if (skill === "sprechen") h += '<div class="cmp text">' + [x, y].map(function (r) { return '<div class="cmpcol"><small>' + fmtDay(r.at) + '</small><div class="mytext long">' + esc(r.recap || r.trans || "–") + "</div></div>"; }).join("") + "</div>";
  return h;
}
function setEval(r, i, ev) { r.parts[i].ev = ev; save(); manual = false; WK.toast(tr("pf.d.saved")); WK.render(true); }
function lines(id) { return el(id).value.split("\n").map(function (s) { return s.replace(/^[-•*\s]+/, "").trim(); }).filter(Boolean); }
Object.assign(A, {
  ppart: function (i) { partIx = +i; manual = false; side = "ok"; showOld = false; ask = null; WK.render(true); },
  peval: function (v, id) {
    var raw = el("pfPaste").value, res = parseEval(raw), r = run(id), p = r.parts[partIx];
    if (!res) { WK.toast(tr("pf.d.bad"), 6000); return; }
    // se hai incollato tutta la risposta, tengo anche la correzione completa
    if (res.rest.length > 200) { if (r.skill === "schreiben" && !p.corr) p.corr = res.rest.slice(0, 30000); else if (r.skill === "sprechen" && !r.recap) r.recap = res.rest.slice(0, 30000); }
    if (res.fix && r.skill === "schreiben") { p.fix = res.fix; side = "ok"; }
    el("pfPaste").value = "";
    setEval(r, partIx, res.ev);
  },
  pmanual: function () { manual = !manual; WK.render(true); },
  pmsave: function (v, id) {
    var raw = el("pmGrade").value.trim().replace(",", "."), g = raw === "" ? null : parseFloat(raw);
    if (g !== null && !(g >= 0 && g <= 10)) { WK.toast(tr("pf.d.gradebad")); return; }
    setEval(run(id), partIx, { grade: g === null ? null : Math.round(g * 10) / 10, review: lines("pmreview"), good: lines("pmgood"), tips: lines("pmtips"), at: Date.now() });
  },
  pcorr: function (v, id) { var t = el("pfCorr").value.trim(); if (!t) return; run(id).parts[partIx].corr = t.slice(0, 30000); el("pfCorr").value = ""; save(); WK.render(true); },
  pcorrdel: function (v, id) { delete run(id).parts[partIx].corr; save(); WK.render(true); },
  pcopytx: function (k, id) { WK.copyText(run(id)[k]); },
  prundel: function (v, id) {
    if (ask !== "run") { ask = "run"; WK.render(true); return; }
    S().runs = S().runs.filter(function (r) { return r.id !== id; }); save(); WK.back();
  }
});

/* ---------------- Sprechen: appunti, cronometro, dopo la conversazione ---------------- */
var sw = { on: false, last: 0, iv: null };
function speakHtml(u) {
  var d = S().talks[u.key] || {}, key = esc(u.key), h = "";
  h += '<section class="panel"><h3>' + tr("pf.s.notes") + "</h3>" + u.tasks.map(function (t) {
    var v = (S().notes[t.id] || {}).v || [], ps = points(t);
    return (u.tasks.length > 1 ? '<div class="subh">Aufgabe ' + t.type + "</div>" : "") + ps.concat([{ t: "" }]).map(function (p, i) {
      return '<label class="notefield">' + (p.t ? '<span lang="de">' + esc(p.t) + "</span>" : "") + '<textarea rows="2" data-note="' + esc(t.id) + '" data-i="' + i + '" placeholder="' + tr("pf.s.notes.ph") + '">' + esc(v[i] || "") + "</textarea></label>";
    }).join("");
  }).join("") + "</section>";
  h += '<section class="panel accent" style="--c:var(--c-sprechen)"><h3>' + tr("pf.s.talk") + "</h3><p>" + tr("pf.s.talk.h") + '</p><button class="btn block" data-act="pscopy" data-v="' + key + '">' + icons.copy + " " + tr("pf.s.copy") + "</button>" +
    '<div class="swatch"><span>' + icons.clock + " " + tr("pf.s.timer") + '</span><b id="swT">' + clock(d.sec || 0) + "</b><small>/ " + u.min + ':00</small><button class="tinybtn" data-act="psw" data-v="' + key + '" id="swB">' + tr(sw.on ? "pf.s.tstop" : "pf.s.tstart") + '</button><button class="tinybtn" data-act="pswreset" data-v="' + key + '">' + tr("pf.s.treset") + "</button></div></section>";
  h += '<section class="panel"><h3>' + tr("pf.s.after") + '</h3><div class="field"><label for="spTrans">' + tr("pf.s.trans") + '</label><textarea class="bigpaste" id="spTrans" placeholder="' + tr("pf.s.trans.ph") + '">' + esc(d.trans || "") + '</textarea></div><div class="field"><label for="spRecap">' + tr("pf.s.recap") + '</label><textarea class="bigpaste" id="spRecap" placeholder="' + tr("pf.s.recap.ph") + '">' + esc(d.recap || "") + '</textarea></div><button class="btn block" data-act="pssave" data-v="' + key + '">' + tr("pf.s.save") + "</button></section>";
  return h;
}
function speakKey() { return WK.state.tab === "sprechen" && WK.state.r.indexOf("t/") === 0 ? WK.state.r.slice(2) : null; }
function saveSpeak() {
  var key = speakKey(); if (!key || !el("spTrans")) return;
  Array.prototype.forEach.call(document.querySelectorAll("#app [data-note]"), function (t) {
    var id = t.getAttribute("data-note"), n = S().notes[id], i = +t.getAttribute("data-i");
    if (!n && !t.value) return;
    n = S().notes[id] = n || { v: [], at: 0 };
    if ((n.v[i] || "") !== t.value) { n.v[i] = t.value; n.at = Date.now(); }
  });
  Object.keys(S().notes).forEach(function (id) { var v = S().notes[id].v; for (var i = 0; i < v.length; i++) v[i] = v[i] || ""; });
  var tx = el("spTrans").value, rc = el("spRecap").value, d = S().talks[key], sec = d ? d.sec || 0 : 0;
  if (tx || rc || sec) S().talks[key] = { sec: sec, trans: tx, recap: rc, at: d && d.trans === tx && d.recap === rc ? d.at : Date.now() };
  else delete S().talks[key];
  save();
}
var spT = null;
document.addEventListener("input", function (e) { if (e.target.id === "spTrans" || e.target.id === "spRecap" || e.target.hasAttribute("data-note")) { clearTimeout(spT); spT = setTimeout(saveSpeak, 600); } });
window.addEventListener("pagehide", saveSpeak);
function swStop() { if (sw.on) { swTick(); sw.on = false; clearInterval(sw.iv); } }
function swTick() {
  var key = sw.key, d = S().talks[key] = S().talks[key] || { sec: 0, trans: "", recap: "", at: Date.now() }, now = Date.now();
  d.sec = Math.round(((d.sec || 0) + (now - sw.last) / 1000) * 10) / 10; sw.last = now;
  if (el("swT") && speakKey() === key) el("swT").textContent = clock(d.sec);
}
Object.assign(A, {
  psw: function (key) {
    if (sw.on) { swStop(); saveSpeak(); } else { sw = { on: true, key: key, last: Date.now(), iv: setInterval(swTick, 500) }; }
    el("swB").textContent = tr(sw.on ? "pf.s.tstop" : "pf.s.tstart");
  },
  pswreset: function (key) { swStop(); if (S().talks[key]) S().talks[key].sec = 0; saveSpeak(); el("swT").textContent = clock(0); el("swB").textContent = tr("pf.s.tstart"); },
  pssave: function (key) {
    swStop(); saveSpeak(); clearTimeout(spT);
    var u = unit("sprechen", key), d = S().talks[key] || {}, tx = (d.trans || "").trim(), rc = (d.recap || "").trim();
    if (!tx && !rc) { WK.toast(tr("pf.s.need")); return; }
    var res = parseEval(rc), t = u.tasks[0], p = part(t);
    p.type = u.type; p.title = u.title;
    if (res) { p.ev = res.ev; if (res.rest) rc = res.rest; }
    var notes = u.tasks.map(function (x) { var n = notesPlain(x); return n && u.tasks.length > 1 ? "Aufgabe " + x.type + "\n" + n : n; }).filter(Boolean).join("\n\n");
    var r = { id: newId(), skill: "sprechen", key: key, type: u.type, title: u.title, at: Date.now(), sec: Math.round(d.sec || 0), lim: u.min, notes: notes, trans: tx.slice(0, 40000), recap: rc.slice(0, 30000), parts: [p] };
    S().runs.push(r); el("spTrans").value = el("spRecap").value = ""; delete S().talks[key]; save();
    WK.markStreakActivity();
    WK.toast(tr("pf.s.saved"));
    WK.go("sprechen/run/" + r.id, { replace: true });
  }
});

/* ---------------- tracce proprie ---------------- */
var of = null;
function toText(blocks) { return (blocks || []).map(function (b) { return b.ul ? b.ul.map(function (x) { return "- " + x; }).join("\n") : b.p || b.q || b.h; }).join("\n"); }
function fromText(s) {
  var out = [], ul = null, p = [];
  function flush() { if (p.length) out.push({ p: p.join("\n") }); p = []; if (ul) out.push({ ul: ul }); ul = null; }
  s.split("\n").forEach(function (l) {
    var m = /^\s*[-•*]\s+(.+)$/.exec(l);
    if (m) { if (p.length) { out.push({ p: p.join("\n") }); p = []; } (ul = ul || []).push(m[1].trim()); }
    else if (!l.trim()) flush();
    else { if (ul) { out.push({ ul: ul }); ul = null; } p.push(l.trim()); }
  });
  flush();
  return out;
}
function ownForm(keep) {
  var sp = of.skill === "sprechen";
  function picks(k, list) { return '<div class="pickrow">' + list.map(function (x) { return '<button type="button" class="pick ' + (of[k].indexOf(x[0]) !== -1 ? "on" : "") + '" data-act="popick" data-id="' + k + '" data-v="' + esc(x[0]) + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>"; }
  WK.openSheet(WK.sheetHead(tr(of.id ? "pf.own.edit" : "pf.own.new")) +
    '<div class="field"><label>' + tr("pf.own.type") + '</label><div class="pickrow">' + [1, 2, 3].map(function (n) { return WK.pickBtn("potype", n, n + " · " + sub(n, of.skill), of.type === n); }).join("") + "</div></div>" +
    '<div class="field"><label for="poTitle">' + tr("pf.own.title") + '</label><input id="poTitle" lang="de" value="' + esc(of.title) + '" /></div><div class="field"><label for="poText">' + tr("pf.own.text") + '</label><textarea id="poText" lang="de" rows="7">' + esc(of.raw) + '</textarea><p class="setnote">' + tr("pf.own.text.h") + "</p></div>" +
    '<div class="two"><div class="field"><label for="poMin">' + tr("pf.own.mins") + '</label><input id="poMin" type="number" min="1" max="90" value="' + of.min + '" /></div>' + (sp ? "" : '<div class="field"><label for="poWords">' + tr("pf.own.words") + '</label><input id="poWords" type="number" min="10" max="400" value="' + of.words + '" /></div>') + "</div>" +
    '<div class="field"><label>' + tr("pf.diff") + '</label><div class="pickrow">' + [1, 2, 3].map(function (n) { return WK.pickBtn("podiff", n, tr("pf.diff" + n), of.diff === n); }).join("") + "</div></div>" +
    '<div class="field"><label>' + tr("pf.own.gram") + "</label>" + picks("gram", WK.gramTopics().map(function (g) { return [g.id, g.title]; })) + '</div><div class="field"><label>' + tr("pf.own.topics") + "</label>" + picks("topics", WK.allTopics().map(function (x) { return [x, tp(x)]; })) + "</div>" +
    '<div class="sheet-actions"><button class="btn ghost" data-act="closesheet">' + tr("ok.cancel") + '</button><button class="btn" data-act="posave">' + tr("ok.save") + "</button></div>", keep);
}
function readOwn() { of.title = el("poTitle").value.trim(); of.raw = el("poText").value; of.min = Math.max(1, Math.min(90, +el("poMin").value || 20)); if (el("poWords")) of.words = Math.max(10, Math.min(400, +el("poWords").value || 80)); }
Object.assign(A, {
  pown: function (skill, id) {
    var t = id && S().own.filter(function (x) { return x.id === id; })[0], g = /^g\/([123])$/.exec(WK.state.r);
    of = t ? Object.assign(WK.clone(t), { raw: toText(t.text) }) : { skill: skill, type: g ? +g[1] : 1, title: "", raw: "", min: skill === "schreiben" ? [20, 25, 15][(g ? +g[1] : 1) - 1] : 3, words: g && g[1] === "3" && skill === "schreiben" ? 40 : 80, diff: 2, topics: [], gram: [] };
    ownForm(false);
    if (!WK.gramTopics().length) WK.loadData("grammatik").then(function () { if (of && el("poTitle")) { readOwn(); ownForm(true); } });
  },
  potype: function (n) { readOwn(); if (!of.id && of.skill === "schreiben") { of.min = [20, 25, 15][n - 1]; of.words = [80, 80, 40][n - 1]; } of.type = +n; ownForm(true); },
  podiff: function (n) { readOwn(); of.diff = +n; ownForm(true); },
  popick: function (v, k) { readOwn(); var i = of[k].indexOf(v); if (i === -1) of[k].push(v); else of[k].splice(i, 1); ownForm(true); },
  posave: function () {
    readOwn();
    if (!of.title || !of.raw.trim()) { WK.toast(tr("pf.own.need")); return; }
    var t = { id: of.id || "own-" + newId(), skill: of.skill, type: of.type, title: of.title, kind: of.kind || "", diff: of.diff, min: of.min, words: of.words, text: fromText(of.raw), topics: of.topics, gram: of.gram };
    S().own = S().own.filter(function (x) { return x.id !== t.id; }).concat([t]); S().seen[t.id] = 1; save();
    WK.closeSheet();
    if (here() === t.skill + "/t/" + t.id) WK.render(true); else WK.go(t.skill + "/t/" + t.id);
  },
  powndel: function (v, id) {
    if (ask !== "own") { ask = "own"; WK.render(true); return; }
    // le prove già fatte restano, con una copia della traccia
    S().own = S().own.filter(function (x) { return x.id !== id; }); delete S().drafts[id]; delete S().talks[id]; save(); WK.back();
  }
});

/* ---------------- ingresso dei due moduli ---------------- */
["schreiben", "sprechen"].forEach(function (skill) {
  WK.views[skill] = function (r) {
    var p = r.split("/"), id = p.slice(1).join("/");
    if (p[0] === "g") return groupView(skill, p[1] === "k" ? "k" : +p[1] || 1);
    if (p[0] === "t") return introView(skill, id);
    if (p[0] === "room" && skill === "schreiben") return roomView(id);
    if (p[0] === "alle") return allView(skill);
    if (p[0] === "run") return runView(skill, p[1]);
    if (p[0] === "cmp") return cmpView(skill, p[1], p[2]);
    return homeView(skill);
  };
  var prev = WK.after[skill];
  WK.after[skill] = function (r) { if (prev) prev(r); if (room && el("room")) enterRoom(); };
  WK.leave[skill] = function (to) {
    leaveRoom(); saveSpeak(); swStop(); clearTimeout(spT);
    ask = null; manual = false; partIx = 0; side = "ok"; showOld = false; confirmSame = false;
    if (String(to).split("/")[0] !== skill) { allG = ""; tasks(skill).forEach(function (t) { S().seen[t.id] = 1; }); save(); }
  };
  function fresh() { return tasks(skill).filter(function (t) { return !t.own && !S().seen[t.id]; }); }
  function open() { return Object.keys(drafts(skill)).map(function (k) { return { u: unit(skill, k), d: drafts(skill)[k] }; }).filter(function (x) { return x.u; }).sort(function (a, b) { return b.d.at - a.d.at; })[0]; }
  WK.badge[skill] = function () { return fresh().length; };
  // le proposte per Start: prima le tracce nuove, poi quelle mai svolte, poi le altre
  WK.pick[skill] = function () {
    function rank(t) { return !t.own && !S().seen[t.id] ? 0 : runsOf(skill, t.id).length ? 2 : 1; }
    return tasks(skill).map(function (t, i) { return { t: t, r: rank(t) * 1e4 + i }; }).sort(function (a, b) { return a.r - b.r; }).map(function (x) {
      var t = x.t, o = skill === "schreiben" ? (t.type === 2 ? ["einen", "Beitrag"] : null) : t.type === 1 ? ["über", "einen", "Plan"] : null;
      return { title: t.title, sub: ["Aufgabe " + t.type, t.min ? tr("pf.min", { n: t.min }) : "", skill === "schreiben" && t.words ? tr("pf.words", { n: t.words }) : ""].filter(Boolean).join(" · "), o: o, v: skill + "/t/" + t.id };
    });
  };
  WK.home[skill] = function () {
    var o = open();
    return o ? { title: o.u.title, at: +new Date(o.d.at) || 0, v: skill + "/t/" + o.u.key } : null;
  };
});
WK.onWipe.push(function () { leaveRoom(true); });
WK._pf = { words: words, match: match, writePrompt: writePrompt, speakPrompt: speakPrompt, unit: unit, grade: grade, fromText: fromText, diff: diff, cleanFix: cleanFix, runsOf: runsOf };
Promise.all([WK.loadData("aufgaben"), WK.loadData("grammatik")]).then(function () { WK.softRender(); });
});
