/* =================================================================
   Filtri di Lesen e Hören: stesso aspetto e stesso comportamento.
   · livello   barra segmentata, una scelta sola (gruppo radio, frecce da tastiera)
   · temi      chip che vanno a capo, scelta multipla
   Lo stato resta nel modulo che li usa: le due sezioni sono indipendenti.
   ================================================================= */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc;
var ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"], LEVELS = ["", "A2", "B1", "B2", "C1"], GOAL = "B1", CUT = 7, FIRST = 6;

// un contenuto può coprire più livelli ("A2-B1"): vale per ognuno di quelli compresi
function levelIn(level, want) {
  if (!want) return true;
  var p = String(level || "").split("-"), a = ORDER.indexOf(p[0]), b = ORDER.indexOf(p[p.length - 1]), w = ORDER.indexOf(want);
  return a !== -1 && w >= a && w <= b;
}
function levelBar(act, cur) {
  return '<div class="lvseg" role="radiogroup" aria-label="' + tr("fl.level") + '">' + LEVELS.map(function (l) {
    var on = l === cur;
    return '<button role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" class="' + (on ? "on" : "") + '" data-act="' + act + '" data-v="' + l + '">' + (l || tr("fl.all")) + "</button>";
  }).join("") + "</div>";
}
// items: [{ id, name }] · sel: elenco degli id scelti · opts: { act, more, open, label }
function chips(items, sel, opts) {
  if (!items.length) return "";
  var cut = items.length > CUT, id = "fl-" + opts.act;
  var show = !cut || opts.open ? items : items.filter(function (x, i) { return i < FIRST || sel.indexOf(x.id) !== -1; });
  return '<div class="flhead" id="' + id + '">' + opts.label + '</div><div class="flchips" role="group" aria-labelledby="' + id + '">' + show.map(function (x) {
    var on = sel.indexOf(x.id) !== -1;
    return '<button class="flchip' + (on ? " on" : "") + '" aria-pressed="' + on + '" data-act="' + opts.act + '" data-v="' + esc(x.id) + '">' + esc(x.name) + "</button>";
  }).join("") + (cut ? '<button class="flchip more" aria-expanded="' + !!opts.open + '" data-act="' + opts.more + '">' + tr(opts.open ? "fl.less" : "fl.more") + "</button>" : "") + "</div>";
}
function levelText(l) { return l ? tr("fl.at", { l: l }) : tr("fl.atall"); }

// dopo il ridisegno il fuoco torna sul comando appena usato
function redraw(act, v) {
  var a = document.activeElement, had = a && a.getAttribute && a.getAttribute("data-act") === act;
  WK.render(true);
  if (!had) return;
  var b = Array.prototype.filter.call(document.querySelectorAll('#app [data-act="' + act + '"]'), function (x) { return v == null || x.getAttribute("data-v") === v; })[0];
  if (b) b.focus({ preventScroll: true });
}
document.addEventListener("keydown", function (e) {
  var b = e.target.closest && e.target.closest(".lvseg [role=radio]"), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!b || (!step && e.key !== "Home" && e.key !== "End")) return;
  e.preventDefault();
  var all = Array.prototype.slice.call(b.parentNode.children), i = all.indexOf(b), n = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + step + all.length) % all.length;
  all[n].focus(); all[n].click();
});

// voci interne di una sezione: tutte visibili, senza scorrimento
WK.subTabs = function (list, cur, act) {
  return '<div class="subtabs" role="tablist">' + list.map(function (t) {
    return '<button role="tab" aria-selected="' + (t[0] === cur) + '" class="' + (t[0] === cur ? "on" : "") + '" data-act="' + act + '" data-v="' + t[0] + '">' + t[1] + "</button>";
  }).join("") + "</div>";
};
WK.filter = { GOAL: GOAL, levelIn: levelIn, levelBar: levelBar, chips: chips, levelText: levelText, redraw: redraw,
  toggle: function (list, v) { var i = list.indexOf(v); if (i === -1) list.push(v); else list.splice(i, 1); } };
});
