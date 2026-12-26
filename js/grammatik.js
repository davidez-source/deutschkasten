/* Grammatik: un corso di 24 lezioni in sei unità, dall'A2 al B1, con prove di unità e ripasso misto
   (contenuti in data/grammatik.json). Le lezioni sono in ordine, ma si possono aprire tutte. */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store;
var UML = ["ä", "ö", "ü", "ß"];
var OK = 80;      // da questa percentuale una lezione è superata
var TEST_N = 12;  // domande in una prova
var ex = null;    // esercizi in corso: { id, i, items, picked, typed, right, miss }
var openU = null; // unità aperte nel programma del corso

WK.normalize.gram = function () { if (!store.gram || typeof store.gram !== "object") store.gram = {}; };
WK.normalize.gram();
WK.merge.gram = function (a, b) {
  var out = Object.assign({}, a);
  Object.keys(b).forEach(function (k) {
    var x = out[k], y = b[k];
    if (!x) out[k] = y;
    else out[k] = Object.assign({}, (y.at || "") > (x.at || "") ? y : x, { best: Math.max(x.best || 0, y.best || 0), tries: Math.max(x.tries || 0, y.tries || 0) });
  });
  return out;
};

function L() { return WK.i18n.lang; }
function topics() { return (WK.data.grammatik && WK.data.grammatik.topics) || []; }
function find(id) { return topics().filter(function (t) { return t.id === id; })[0]; }
WK.gramTopic = find;
WK.gramTopics = topics;
WK.gramTitle = function (t) { return t.title; };
function units() { return (WK.data.grammatik && WK.data.grammatik.units) || []; }
function best(id) { return (store.gram[id] || {}).best || 0; }
function isTest(id) { return id === "mix" || String(id).indexOf("test:") === 0; }
function unitAt(id) { for (var i = 0; i < units().length; i++) if (units()[i].topics.indexOf(id) !== -1) return i; return -1; }
// superata con i suoi esercizi oppure con la prova dell'unità
function done(id) { return best(id) >= OK || best("test:" + unitAt(id)) >= OK; }
function doneN() { return topics().length ? topics().filter(function (t) { return done(t.id); }).length : Object.keys(store.gram).filter(function (k) { return !isTest(k) && best(k) >= OK; }).length; }
function pos(id) { return topics().map(function (t) { return t.id; }).indexOf(id); }
function lessonNo(id) { return tr("gr.lesson", { a: pos(id) + 1, b: topics().length }); }
function tried() { return topics().filter(function (t) { return store.gram[t.id] || done(t.id); }); }
WK.gramBadge = function () {
  var n = doneN();
  return n ? n + "/" + (topics().length || 24) : "";
};
// il prossimo passo: la prima lezione non superata, oppure la prova di un'unità appena finita
function nextStep() {
  for (var i = 0; i < units().length; i++) {
    var open = units()[i].topics.filter(function (id) { return !done(id); })[0];
    if (open) return { id: open, unit: i };
    if (!store.gram["test:" + i] && units()[i].topics.some(function (id) { return best(id) >= OK; })) return { id: "test:" + i, unit: i, test: true };
  }
  return null;
}
function firstOpen() { return topics().filter(function (t) { return !done(t.id); })[0]; }

// la scheda grande: che cosa fare adesso, e in piccolo a che punto sei
function hero(hub) {
  var n = nextStep(), t = n && !n.test ? find(n.id) : null, g = t && store.gram[t.id], skip = n && n.test && firstOpen(), all = topics().length, d = doneN(), h = '<section class="bigcard">';
  if (hub) h += '<div class="bighead"><span class="exico">' + icons.gram + "</span><b>" + tr("ex.gram") + "</b></div>";
  if (t) h += '<p class="bigsmall">' + lessonNo(t.id) + " · " + t.level + '</p><h2 class="bigt" lang="de">' + esc(t.title) + "</h2><p>" + esc(L() === "de" ? t.sum.de : t.it + ". " + t.sum.it) + '</p><button class="btn block" data-act="go" data-v="grammatik/' + t.id + '">' + tr(g ? "gr.go.on" : d ? "gr.go.next" : "gr.go.first") + "</button>" + (g ? '<p class="hint">' + tr("gr.lastres", { p: g.last }) + "</p>" : "");
  else if (n) h += '<p class="bigsmall">' + tr("gr.unit", { n: n.unit + 1 }) + " · " + esc(units()[n.unit][L()]) + '</p><h2 class="bigt">' + tr("gr.test") + "</h2><p>" + tr("gr.test.p", { n: TEST_N }) + '</p><button class="btn block" data-act="gstart" data-v="' + n.id + '">' + tr("gr.test.go") + "</button>" + (skip ? '<button class="linkbtn bigskip" data-act="go" data-v="grammatik/' + skip.id + '">' + tr("gr.skip") + "</button>" : "");
  else h += '<h2 class="bigt">' + tr("gr.alldone") + "</h2><p>" + tr("gr.alldone.p") + '</p><button class="btn block" data-act="gstart" data-v="mix">' + tr("gr.mix") + "</button>";
  h += '<div class="gprog"><span class="gbar" aria-hidden="true"><i style="width:' + Math.round(d / all * 100) + '%"></i></span><small>' + tr("gr.prog", { n: d, b: all }) + "</small>" + (hub ? '<button class="linkbtn" data-act="go" data-v="grammatik">' + tr("gr.course") + "</button>" : "") + "</div>";
  return h + "</section>";
}
WK.gramCard = function () {
  if (!WK.need("grammatik")) return hero(true);
  return '<section class="bigcard"><div class="bighead"><span class="exico">' + icons.gram + "</span><b>" + tr("ex.gram") + "</b></div><p>" + tr("ex.gram.p") + '</p><button class="btn block" data-act="go" data-v="grammatik">' + tr("gr.course") + "</button></section>";
};

function pct(id) { return store.gram[id] ? '<span class="exbadge' + (best(id) >= OK ? " ok" : "") + '">' + best(id) + "%</span>" : ""; }
function courseMap() {
  var n = nextStep(), cur = n ? n.unit : -1, curPos = n && !n.test ? pos(n.id) : topics().length;
  if (!openU) { openU = {}; if (cur >= 0) openU[cur] = 1; }
  return units().map(function (u, i) {
    var ok = u.topics.filter(done).length, open = !!openU[i];
    var h = '<div class="gunit' + (open ? " open" : "") + '"><button class="gunithead" data-act="gunit" data-v="' + i + '" aria-expanded="' + open + '"><span><small>' + tr("gr.unit", { n: i + 1 }) + " · " + u.level + "</small><b>" + esc(u[L()]) + "</b></span><i>" + (ok === u.topics.length ? "✓" : ok + "/" + u.topics.length) + "</i>" + icons.next + "</button>";
    if (!open) return h + "</div>";
    h += u.topics.map(function (id) {
      var t = find(id), p = pos(id), fin = done(id);
      return '<button class="glesson' + (fin ? " done" : p === curPos ? " now" : "") + '" data-act="go" data-v="grammatik/' + id + '"><i aria-hidden="true">' + (fin ? "✓" : p + 1) + '</i><span class="extxt"><b lang="de">' + esc(t.title) + "</b><small>" + (p === curPos ? tr("gr.now") + (L() === "it" ? " · " : "") : "") + (L() === "it" ? esc(t.it) : p === curPos ? "" : esc(t.sum.de)) + "</small></span>" + pct(id) + "</button>";
    }).join("");
    return h + '<button class="glesson test" data-act="gstart" data-v="test:' + i + '"><i aria-hidden="true">' + icons.quiz + '</i><span class="extxt"><b>' + tr("gr.test") + "</b><small>" + tr(ok < u.topics.length ? "gr.test.known" : "gr.test.p", { n: TEST_N }) + "</small></span>" + pct("test:" + i) + "</button></div>";
  }).join("");
}
function listView() {
  var h = WK.topbar(tr("ex.gram"), tr("gr.sub")), wait = WK.need("grammatik");
  if (wait) return h + wait;
  h += hero(false);
  if (tried().length > 1) h += '<button class="exrow" data-act="gstart" data-v="mix"><span class="exico">' + icons.cards + '</span><span class="extxt"><b>' + tr("gr.mix") + "</b><small>" + tr("gr.mix.p", { n: TEST_N }) + '</small></span><span class="exgo">' + icons.next + "</span></button>";
  return h + '<h2 class="section-h">' + tr("gr.map") + '</h2><p class="setnote" style="margin:-4px 0 10px">' + tr("gr.map.p") + "</p>" + courseMap() + '<p class="setnote">' + tr("gr.review") + "</p>";
}

function topicView(t) {
  var g = store.gram[t.id];
  var h = WK.topbar(lessonNo(t.id), tr("gr.unit", { n: unitAt(t.id) + 1 }) + " · " + t.level) + '<h2 class="bigt" lang="de" style="margin-top:6px">' + esc(t.title) + "</h2>", i = pos(t.id), prev = topics()[i - 1], next = topics()[i + 1];
  h += '<p class="lead" style="margin-top:0">' + esc(L() === "de" ? t.sum.de : t.it + ". " + t.sum.it) + '</p><h2 class="section-h">' + tr("gr.rules") + '</h2><div class="rules">';
  t.rules.forEach(function (r) {
    h += '<div class="rule"><p>' + esc(r[L()]) + "</p>" + r.ex.map(function (e) {
      return '<div class="example"><button class="speak" data-act="gsay" data-v="' + esc(e[0]) + '" aria-label="' + tr("lx.listen") + '">' + icons.sound + "</button><span>" + esc(e[0]) + "<em>" + esc(e[1]) + "</em></span></div>";
    }).join("") + "</div>";
  });
  h += '</div><button class="btn block" style="margin-top:16px" data-act="gstart" data-v="' + t.id + '">' + tr("gr.start") + " · " + tr("gr.n", { n: t.ex.length }) + "</button>";
  if (g) h += '<p class="hint">' + tr("gr.last", { d: g.at.split("-").reverse().join("."), p: g.last }) + " · " + tr("gr.best", { p: g.best }) + "</p>";
  function link(x, k) { return x ? '<button class="linkbtn" data-act="gjump" data-v="' + x.id + '">' + tr(k) + "</button>" : "<span></span>"; }
  return h + '<div class="gnav">' + link(prev, "gr.prev") + link(next, "gr.nextl") + "</div>";
}

// titolo delle prove, che non sono lezioni vere e proprie
function headOf(id) {
  if (id === "mix") return WK.topbar(tr("gr.mix"), tr("ex.gram"), { back: true });
  if (isTest(id)) { var i = +id.split(":")[1]; return WK.topbar(tr("gr.test"), tr("gr.unit", { n: i + 1 }) + " · " + units()[i][L()], { back: true }); }
  return WK.topbar(lessonNo(id), find(id).title);
}
function resultView(id) {
  var p = Math.round(ex.right / ex.items.length * 100), pass = p >= OK, test = isTest(id), step = nextStep(), ret = WK.state.ret, main = !!ret;
  function btn(act, v, label) { var h = '<button class="btn block' + (main ? " ghost" : "") + '" data-act="' + act + '" data-v="' + v + '">' + label + "</button>"; main = true; return h; }
  var h = headOf(id) + '<div class="sessiondone"><div class="big">' + p + '%</div><p style="margin:4px 0 0">' + tr("gr.res", { a: ex.right, b: ex.items.length }) + "</p>" +
    (id === "mix" ? "" : '<p class="setnote" style="margin:4px 0 0">' + tr(pass ? (test ? "gr.pass.t" : "gr.pass") : "gr.fail", { p: OK }) + "</p>") + '<div class="gres">';
  if (ret) h += '<button class="btn block" data-act="goret">' + esc(tr("home.ret", { x: ret.label })) + "</button>";
  if (!pass) h += btn("gstart", id, tr("gr.again"));
  if (id !== "mix" && step) h += step.test ? btn("gstart", step.id, tr("gr.test.go")) : step.id === id ? "" : btn("gjump", step.id, tr("gr.nextl") + ": " + esc(find(step.id).title));
  // non ancora superata: si può andare avanti lo stesso
  if (!pass && !test && topics()[pos(id) + 1] && step && step.id === id) h += btn("gjump", topics()[pos(id) + 1].id, tr("gr.anyway"));
  if (pass) h += btn("gstart", id, tr("gr.again"));
  h += '<button class="btn ghost block" data-act="' + (test ? "gcourse" : "back") + '">' + tr(test ? "gr.course" : "gr.back") + "</button></div>";
  var miss = test ? Object.keys(ex.miss).sort(function (a, b) { return ex.miss[b] - ex.miss[a]; }) : [];
  if (miss.length) h += '<h2 class="section-h" style="text-align:left">' + tr("gr.weak") + "</h2>" + miss.map(function (k) { return '<button class="rowlink" data-act="gjump" data-v="' + k + '"><span lang="de">' + esc(find(k).title) + "</span><small>" + tr("gr.wrong", { n: ex.miss[k] }) + "</small></button>"; }).join("");
  return h + "</div>";
}
function exView(id) {
  if (ex.i >= ex.items.length) return resultView(id);
  var h = headOf(id);
  var it = ex.items[ex.i], done = ex.picked !== null;
  h += '<div class="progressbar" aria-hidden="true"><i style="width:' + Math.round(ex.i / ex.items.length * 100) + '%"></i></div>' +
    '<div class="resultline"><span>' + tr("gr.of", { a: ex.i + 1, b: ex.items.length }) + '</span><button class="linkbtn" data-act="back">' + tr("gr.stop") + "</button></div>";
  h += '<div class="qcard"><div class="qtext">' + esc(it.q).replace(/___/g, '<span class="gap"></span>') + "</div>";
  if (it.t === "mc") {
    h += '<div class="qopts">' + it.order.map(function (o, n) {
      var c = !done ? "" : o === it.a ? " right" : o === ex.picked ? " wrongpick" : "";
      return '<button class="qopt' + c + '" data-act="ganswer" data-v="' + o + '"><span class="k">' + (n + 1) + "</span>" + esc(it.o[o]) + "</button>";
    }).join("") + "</div>";
  } else {
    h += '<input id="gramInput" class="qinput' + (done ? (ex.ok ? " right" : " wrongpick") : "") + '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" value="' + esc(ex.typed) + '"' + (done ? " readonly" : "") + ' aria-label="' + tr("gr.type") + '" />';
    if (!done) h += '<div class="umlauts">' + UML.map(function (c) { return '<button data-act="guml" data-v="' + c + '">' + c + "</button>"; }).join("") + '</div><button class="btn block" style="margin-top:12px" data-act="gcheck">' + tr("qz.check") + "</button>";
  }
  if (done) {
    h += '<div class="verdict ' + (ex.ok ? "ok" : "no") + '"><b>' + tr(ex.ok ? "qz.ok" : "qz.no") + "</b>" +
      (ex.ok ? "" : esc(tr("gr.right", { x: it.t === "mc" ? it.o[it.a] : it.a[0] })) + "<br>") + esc(it[L()]) + (isTest(id) ? "<small>" + tr("gr.from", { x: esc(find(it.src).title) }) + "</small>" : "") + "</div>" +
      '<button class="btn block" style="margin-top:14px" data-act="gnext">' + tr(ex.i + 1 < ex.items.length ? "gr.next" : "gr.end") + "</button>";
  }
  return h + "</div>";
}

WK.views.grammatik = function (r) {
  if (!r) return listView();
  var wait = WK.need("grammatik");
  if (wait) return WK.topbar(tr("ex.gram"), "") + wait;
  var p = r.split("/"), t = find(p[0]);
  if (!t && !(p[1] === "ex" && isTest(p[0]) && makeItems(p[0]).length)) return listView();
  if (p[1] !== "ex") return topicView(t);
  if (!ex || ex.id !== p[0]) begin(p[0]);
  return exView(p[0]);
};
WK.after.grammatik = function () { var i = WK.el("gramInput"); if (i && !i.readOnly) i.focus({ preventScroll: true }); };
WK.leave.grammatik = function (to) { if (String(to).indexOf("grammatik/") !== 0) ex = null; if (String(to).indexOf("grammatik") !== 0) openU = null; };

// domande: tutte quelle della lezione, oppure un po' per ognuna delle lezioni della prova
function makeItems(id) {
  function of(t) { return WK.shuffle(t.ex).map(function (e) { return Object.assign({ src: t.id }, e); }); }
  if (!isTest(id)) return of(find(id));
  var unit = units()[+id.split(":")[1]], from = id === "mix" ? tried() : unit ? unit.topics.map(find) : [], out = [];
  var piles = WK.shuffle(from).map(of);
  while (out.length < TEST_N && piles.some(function (p) { return p.length; })) piles.forEach(function (p) { if (p.length && out.length < TEST_N) out.push(p.shift()); });
  return WK.shuffle(out);
}
function begin(id) {
  ex = { id: id, i: 0, right: 0, miss: {}, picked: null, typed: "", ok: false, items: makeItems(id).map(function (e) {
    return Object.assign(e, e.t === "mc" ? { order: WK.shuffle(e.o.map(function (o, n) { return n; })) } : {});
  }) };
}
// qui gli Umlaut contano: "konnte" e "könnte" sono due forme diverse
function norm(s) { return String(s).trim().toLowerCase().normalize("NFC").replace(/ß/g, "ss").replace(/\s+/g, " "); }
function settle(ok) {
  ex.ok = ok;
  if (ok) ex.right++;
  else { var k = ex.items[ex.i].src; ex.miss[k] = (ex.miss[k] || 0) + 1; }
  WK.render(true);
}
Object.assign(WK.ACTIONS, {
  gsay: function (v) { WK.speak(v); },
  gunit: function (v) { openU[v] = openU[v] ? 0 : 1; WK.render(true); var b = document.querySelector('.gunithead[data-v="' + v + '"]'); if (b) b.focus({ preventScroll: true }); },
  gjump: function (id) { WK.go("grammatik/" + id, { replace: true }); },
  gcourse: function () { WK.go("grammatik", { replace: true }); },
  gstart: function (id) { if (!find(id) && !isTest(id)) return; begin(id); if (!ex.items.length) { ex = null; return; } if (WK.state.r === id + "/ex") WK.render(); else WK.go("grammatik/" + id + "/ex"); },
  ganswer: function (v) { if (ex && ex.picked === null) { ex.picked = +v; settle(+v === ex.items[ex.i].a); } },
  guml: function (v) { var i = WK.el("gramInput"); if (i) WK.insertAt(i, v); },
  gcheck: function () {
    var i = WK.el("gramInput");
    if (!ex || ex.picked !== null || !i || !i.value.trim()) return;
    ex.typed = i.value; ex.picked = "typed";
    settle(ex.items[ex.i].a.some(function (a) { return norm(a) === norm(i.value); }));
  },
  gnext: function () {
    ex.i++; ex.picked = null; ex.typed = "";
    if (ex.i >= ex.items.length) {
      var pct = Math.round(ex.right / ex.items.length * 100), g = store.gram[ex.id] || { best: 0, tries: 0 };
      store.gram[ex.id] = { best: Math.max(g.best, pct), last: pct, at: WK.today(), tries: g.tries + 1 };
      WK.save("gram");
      WK.markStreakActivity();
    }
    WK.render();
  }
});
document.addEventListener("keydown", function (e) {
  if (WK.state.tab !== "grammatik" || !ex || WK.sheet() || ex.i >= ex.items.length) return;
  var it = ex.items[ex.i];
  if (e.key === "Enter" && (ex.picked !== null || (e.target && e.target.id === "gramInput"))) { e.preventDefault(); WK.ACTIONS[ex.picked !== null ? "gnext" : "gcheck"](); }
  else if (it.t === "mc" && ex.picked === null && +e.key >= 1 && +e.key <= it.order.length) WK.ACTIONS.ganswer(it.order[+e.key - 1]);
});

WK.stats.push(function () {
  var k = Object.keys(store.gram);
  if (!k.length) return "";
  WK.need("grammatik");
  return '<h2 class="section-h">' + tr("ex.gram") + '</h2><button class="rowlink" data-act="go" data-v="grammatik"><span>' + tr("prof.gram") + "</span><small>" + (WK.gramBadge() || "0/" + (topics().length || 24)) + "</small></button>";
});
});
