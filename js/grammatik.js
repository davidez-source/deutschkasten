/* Grammatik: dodici schede B1 con regole, esempi ed esercizi (contenuti in data/grammatik.json). */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store;
var UML = ["ä", "ö", "ü", "ß"];
var ex = null;    // esercizi in corso: { id, i, items, picked, typed, right }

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
WK.gramBadge = function () {
  var n = Object.keys(store.gram).filter(function (k) { return store.gram[k].best >= 80; }).length;
  return n ? n + "/" + (topics().length || 12) : "";
};

function listView() {
  var h = WK.topbar(tr("ex.gram"), tr("gr.sub")), wait = WK.need("grammatik");
  if (wait) return h + wait;
  h += '<div class="exlist">' + topics().map(function (t) {
    var g = store.gram[t.id];
    return '<button class="exrow" data-act="go" data-v="grammatik/' + t.id + '"><span class="extxt"><b>' + esc(t.title) + "</b><small>" + esc(L() === "de" ? t.sum.de : t.it + " · " + t.sum.it) + "</small></span>" +
      (g ? '<span class="exbadge' + (g.best >= 80 ? " ok" : "") + '">' + g.best + "%</span>" : "") + '<span class="exgo">' + icons.next + "</span></button>";
  }).join("") + "</div>";
  return h + '<p class="setnote">' + tr("gr.review") + "</p>";
}

function topicView(t) {
  var g = store.gram[t.id];
  var h = WK.topbar(t.title, L() === "de" ? "" : t.it);
  h += '<p class="lead">' + esc(t.sum[L()]) + '</p><h2 class="section-h">' + tr("gr.rules") + '</h2><div class="rules">';
  t.rules.forEach(function (r) {
    h += '<div class="rule"><p>' + esc(r[L()]) + "</p>" + r.ex.map(function (e) {
      return '<div class="example"><button class="speak" data-act="gsay" data-v="' + esc(e[0]) + '" aria-label="' + tr("lx.listen") + '">' + icons.sound + "</button><span>" + esc(e[0]) + "<em>" + esc(e[1]) + "</em></span></div>";
    }).join("") + "</div>";
  });
  h += '</div><button class="btn block" style="margin-top:16px" data-act="gstart" data-v="' + t.id + '">' + tr("gr.start") + " · " + tr("gr.n", { n: t.ex.length }) + "</button>";
  if (g) h += '<p class="hint">' + tr("gr.last", { d: g.at.split("-").reverse().join("."), p: g.last }) + " · " + tr("gr.best", { p: g.best }) + "</p>";
  return h;
}

function exView(t) {
  var h = WK.topbar(t.title, "");
  if (ex.i >= ex.items.length) {
    var pct = Math.round(ex.right / ex.items.length * 100);
    return h + '<div class="sessiondone"><div class="big">' + pct + '%</div><p style="margin:4px 0 18px">' + tr("gr.res", { a: ex.right, b: ex.items.length }) + "</p>" +
      (WK.state.ret ? '<button class="btn block" style="margin-bottom:8px" data-act="goret">' + esc(tr("home.ret", { x: WK.state.ret.label })) + "</button>" : "") +
      '<button class="btn block' + (WK.state.ret ? " ghost" : "") + '" data-act="gstart" data-v="' + t.id + '">' + tr("gr.again") + '</button><button class="btn ghost block" style="margin-top:8px" data-act="back">' + tr("gr.back") + "</button></div>";
  }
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
      (ex.ok ? "" : esc(tr("gr.right", { x: it.t === "mc" ? it.o[it.a] : it.a[0] })) + "<br>") + esc(it[L()]) + "</div>" +
      '<button class="btn block" style="margin-top:14px" data-act="gnext">' + tr(ex.i + 1 < ex.items.length ? "gr.next" : "gr.end") + "</button>";
  }
  return h + "</div>";
}

WK.views.grammatik = function (r) {
  if (!r) return listView();
  var wait = WK.need("grammatik");
  if (wait) return WK.topbar(tr("ex.gram"), "") + wait;
  var p = r.split("/"), t = find(p[0]);
  if (!t) return listView();
  if (p[1] !== "ex") return topicView(t);
  if (!ex || ex.id !== t.id) begin(t);
  return exView(t);
};
WK.after.grammatik = function () { var i = WK.el("gramInput"); if (i && !i.readOnly) i.focus({ preventScroll: true }); };
WK.leave.grammatik = function (to) { if (String(to).indexOf("grammatik/") !== 0) ex = null; };

function begin(t) {
  ex = { id: t.id, i: 0, right: 0, picked: null, typed: "", ok: false, items: WK.shuffle(t.ex).map(function (e) {
    return Object.assign({}, e, e.t === "mc" ? { order: WK.shuffle(e.o.map(function (o, n) { return n; })) } : {});
  }) };
}
// qui gli Umlaut contano: "konnte" e "könnte" sono due forme diverse
function norm(s) { return String(s).trim().toLowerCase().normalize("NFC").replace(/ß/g, "ss").replace(/\s+/g, " "); }
function settle(ok) {
  ex.ok = ok;
  if (ok) ex.right++;
  WK.render(true);
}
Object.assign(WK.ACTIONS, {
  gsay: function (v) { WK.speak(v); },
  gstart: function (id) { var t = find(id); if (!t) return; begin(t); if (WK.state.r === id + "/ex") WK.render(); else WK.go("grammatik/" + id + "/ex"); },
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
  return '<h2 class="section-h">' + tr("ex.gram") + '</h2><button class="rowlink" data-act="go" data-v="grammatik"><span>' + tr("prof.gram") + "</span><small>" + (WK.gramBadge() || "0/12") + "</small></button>";
});
});
