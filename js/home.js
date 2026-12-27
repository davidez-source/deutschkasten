/* Start: la giornata in una frase tedesca. Il verbo sceglie l'attività (e con lei il colore e che cosa si apre);
   toccando un'altra parola la frase si riordina e il verbo resta al secondo posto. */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store, el = WK.el;
var MODS = ["lesen", "hoeren", "schreiben", "sprechen"];
var DAY = ["wiederholen", "lernen"].concat(MODS);
var VERB = {                       // infinito · prima persona
  wiederholen: ["wiederholen", "wiederhole"], lernen: ["lernen", "lerne"], lesen: ["lesen", "lese"],
  hoeren: ["hören", "höre"], schreiben: ["schreiben", "schreibe"], sprechen: ["sprechen", "spreche"]
};
var EASE = "cubic-bezier(.2,.9,.2,1)", MOVE = 620, HINT = "dk_szhint";
var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
var chosen = null,                 // attività scelta a mano; finché è vuota decide il ripasso
    front = "t",                   // chi apre la frase: t = quando, s = chi, o = che cosa
    alt = {},                      // per ogni sezione, quale proposta si sta guardando
    moving = 0, again = false, noteT = 0;

function safe(f) { try { return f ? f() : null; } catch (e) { console.error(e); return null; } }
function greeting() {
  var h = new Date().getHours(), nick = store.prefs.nick;
  return tr(h >= 5 && h < 11 ? "home.morning" : h >= 11 && h < 18 ? "home.day" : "home.evening") + (nick ? ", " + nick : "") + "!";
}
function avatar() {
  var nick = store.prefs.nick;
  return '<button class="avatar" data-act="go" data-v="progressi" aria-label="' + tr("home.profile") + '">' + (nick ? esc(Array.from(nick)[0].toUpperCase()) : icons.user) + "</button>";
}
function streak() {
  var n = store.stats.streak || 0;
  return '<button class="wgstreak" data-act="streak" aria-label="' + tr("st.open") + ": " + n + '">' + (n ? WK.flameHtml(n) : '<span class="flame flame-idle" aria-hidden="true">' + icons.flame + "</span>") + "<b>" + n + "</b></button>";
}

/* ---------------- che cosa propone ogni verbo ---------------- */
// o: oggetto della frase · t, p: titolo e riga sotto (de = in tedesco) · go, other: [testo, azione, valore]
function current() { return chosen || (WK.dueItems().length ? "wiederholen" : "lernen"); }
function review() {
  var due = WK.dueItems(), n = due.length, other = [tr("ex.title"), "go", "uebungen"];
  if (!n) return { o: ["nichts"], t: tr("home.none"), p: tr("home.sz.free"), go: [tr("home.sz.train"), "go", "ripasso"], other: other };
  return {
    o: n === 1 ? ["ein", "Wort"] : [String(n), "Wörter"], t: tr("home.sz.due", { n: n }),
    p: due.slice(0, 3).map(WK.headword).join(", ") + (n > 3 ? " …" : ""), pde: true, go: [tr("home.go"), "startdue"], other: other
  };
}
function learn() {
  var all = WK.allItems(), left = all.filter(function (i) { return WK.isNew(i.id); }).length, sm = WK.samCount ? WK.samCount() : 0;
  var other = sm ? [tr("sm.t") + " " + sm, "go", "sammlung"] : [tr("lx.title"), "go", "lessico"];
  return {
    o: left || !all.length ? ["neue", "Wörter"] : ["nichts", "Neues"], t: !all.length ? tr("ok.loading") : left ? tr("home.sz.left", { n: left }) : tr("home.sz.all"),
    p: !all.length ? "" : left ? tr("home.sz.seen", { a: all.length - left, b: all.length }) : tr("home.sz.free"),
    go: left || !all.length ? [tr("home.new"), "startnew"] : [tr("ex.title"), "go", "uebungen"], other: other
  };
}
// prima ciò che è rimasto a metà, poi le proposte della sezione
function picks(id) {
  var half = safe(WK.home[id]), list = safe(WK.pick[id]) || [];
  return half ? [Object.assign({ half: true }, half)].concat(list.filter(function (x) { return x.v !== half.v; })) : list;
}
var OBJ = { lesen: ["einen", "Artikel"], hoeren: ["einen", "Podcast"], schreiben: ["eine", "E-Mail"], sprechen: ["über", "ein", "Thema"] };
function section(id) {
  var list = picks(id), x = list[(alt[id] || 0) % (list.length || 1)], n = safe(WK.badge[id]) || 0;
  if (!x) return { o: OBJ[id], t: tr("home." + id + ".sub"), p: "", go: [tr("home.sz." + id), "go", id] };
  return {
    o: x.o || OBJ[id], t: x.title, tde: true, p: [x.half ? tr("home.sz.half") : x.sub, n ? tr("home.badge", { n: n }) : ""].filter(Boolean).join(" · "),
    go: [tr(x.half ? "home.resume" : "home.sz." + id), "go", x.v], other: list.length > 1 ? [tr("home.sz.other." + id), "szother"] : null
  };
}
function day(id) { return id === "wiederholen" ? review() : id === "lernen" ? learn() : section(id); }

/* ---------------- la frase ---------------- */
function words(id, d) {
  var text = { t: ["heute"], s: ["ich"], v: [VERB[id][1]], o: d.o }, out = [];
  [front, "v"].concat(["s", "t", "o"].filter(function (p) { return p !== front; })).forEach(function (p) {
    text[p].forEach(function (w, k) { out.push({ p: p, k: k, w: w }); });
  });
  out[0].w = out[0].w.charAt(0).toUpperCase() + out[0].w.slice(1);
  out[out.length - 1].w += ".";
  return out;
}
// di ogni blocco solo la prima parola prende il fuoco: la frase intera la legge #szfull
function satzHtml(list) {
  return list.map(function (x) {
    return '<button class="' + (x.p === "v" ? "szv" : "szw") + '" data-act="szword" data-v="' + x.p + '" data-key="' + x.p + x.k + '"' + (x.k ? ' tabindex="-1" aria-hidden="true"' : "") +
      (x.p === "v" ? ' aria-label="' + tr("home.sz.verb") + '"><i>' + esc(x.w) + "</i>" : ">" + esc(x.w)) + "</button>";
  }).join("");
}
function btn(x, cls, more) { return x ? '<button class="' + cls + '" data-act="' + x[1] + '"' + (x[2] ? ' data-v="' + esc(x[2]) + '"' : "") + "><span>" + esc(x[0]) + "</span>" + (more || "") + "</button>" : ""; }
function whatHtml(d) {
  return '<div class="sztext"><h2' + (d.tde ? ' lang="de"' : "") + ">" + esc(d.t) + '</h2><p id="szp"' + (d.pde ? ' lang="de"' : "") + ">" + esc(d.p) + '</p></div><div class="szbtns">' + btn(d.go, "szgo", icons.next) + btn(d.other, "szother") + "</div>";
}
// una riga sola: la cosa lasciata a metà più di recente, se non è già quella proposta dalla frase
function resumeHtml(id) {
  var r = MODS.map(function (m) { var x = safe(WK.home[m]); return x ? Object.assign({ id: m }, x) : null; }).filter(Boolean).sort(function (a, b) { return b.at - a.at; })[0];
  return r ? '<button class="szresume" data-act="go" data-v="' + esc(r.v) + '"' + (r.id === id ? ' style="visibility:hidden"' : "") + "><b>" + tr("home.resume") + '</b><span lang="de">' + esc(r.title) + "</span></button>" : "";
}

WK.views.start = function () {
  var date = new Date().toLocaleDateString(WK.i18n.locale(), { weekday: "long", day: "numeric", month: "long" });
  var id = current(), d = day(id), list = words(id, d), h = WK.topbar(greeting(), date, { left: avatar(), back: false, actions: streak() });
  document.body.setAttribute("data-satz", id);
  if (!store.prefs.nick && !store.prefs.nickAsked) h += '<div class="sznick"><button data-act="nickask">' + tr("home.nick.q") + '</button><button data-act="nickskip" aria-label="' + tr("home.nick.skip") + '">✕</button></div>';
  return h + '<div class="satzhome" id="satzhome"><p class="sr" id="szfull" lang="de" aria-live="polite">' + esc(plain(list)) + '</p><p class="sr" id="szsay" aria-live="polite"></p>' +
    '<div class="szbox" id="szbox"><div class="satz" id="satz" lang="de">' + satzHtml(list) + "</div></div>" +
    '<section class="szwhat">' + (WK.lsGet(HINT, 0) ? "" : '<p class="szhint" id="szhint">' + tr("home.sz.hint") + "</p>") + '<div id="szres">' + resumeHtml(id) + '</div><div class="szdots" role="group" aria-label="' + tr("home.sz.verb") + '">' +
    DAY.map(function (k) { return '<button lang="de" data-act="szgo" data-v="' + k + '" aria-label="' + VERB[k][0] + '" aria-current="' + (k === id) + '"></button>'; }).join("") + '</div><div id="szwhat">' + whatHtml(d) + "</div></section></div>";
};
function plain(list) { return list.map(function (x) { return x.w; }).join(" "); }

// la frase riempie lo spazio che c'è; se non basta (schermo basso, avvisi, testo ingrandito) si stringe
function fit() {
  var box = el("szbox"), s = el("satz"), k = 1;
  if (!box || !s) return;
  s.style.setProperty("--k", 1);
  while (k > .45 && (s.offsetHeight > box.clientHeight || s.scrollWidth > box.clientWidth)) { k -= .05; s.style.setProperty("--k", k); }
  // se la pagina deve scorrere, il gesto verticale resta dello scorrimento
  el("satzhome").classList.toggle("scrolls", document.documentElement.scrollHeight > window.innerHeight + 2);
}
var ro = window.ResizeObserver ? new ResizeObserver(fit) : null, prevAfter = WK.after.start;
WK.after.start = function (r) {
  if (prevAfter) prevAfter(r);
  fit();
  if (ro) { ro.disconnect(); ro.observe(el("szbox")); }
};
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
if (!ro) window.addEventListener("resize", fit);
WK.leave.start = function () { stopNote(); done(); };

/* ---------------- movimento ---------------- */
function done() {
  if (!moving) return;
  clearTimeout(moving); moving = 0;
  document.body.classList.remove("szrun");
  WK.paintChrome();
  if (again) { again = false; WK.softRender(); }
}
// un aggiornamento di fondo non deve troncare la frase mentre si muove: aspetta la fine
WK.busy.push(function () { if (moving && WK.state.tab === "start") again = true; return !!moving; });

function paint(dir, verb) {
  var satz = el("satz"), id = current(), d = day(id), list = words(id, d), old = {}, a = document.activeElement;
  if (!satz) return;
  var anim = !calm.matches && !!satz.animate, v0 = satz.querySelector(".szv"), was = v0.firstChild.textContent, go0 = WK.$(".szgo"), bg = [v0, go0].map(function (x) { return getComputedStyle(x).backgroundColor; });
  var focus = !el("satzhome").contains(a) ? "" : a.dataset.key ? '[data-key="' + a.dataset.key + '"]' : a.classList.contains("szgo") ? ".szgo" : a.classList.contains("szother") ? ".szother" : "";
  Array.prototype.forEach.call(satz.children, function (x) { old[x.dataset.key] = x.getBoundingClientRect(); });
  stopNote();
  clearTimeout(moving); moving = 0;
  document.body.classList.toggle("szrun", anim);
  document.body.setAttribute("data-satz", id);
  satz.innerHTML = satzHtml(list);
  el("szfull").textContent = plain(list);
  el("szwhat").innerHTML = whatHtml(d);
  el("szres").innerHTML = resumeHtml(id);
  Array.prototype.forEach.call(document.querySelectorAll(".szdots button"), function (b) { b.setAttribute("aria-current", b.getAttribute("data-v") === id); });
  fit();
  if (focus && WK.$(focus)) WK.$(focus).focus({ preventScroll: true });
  if (!anim) { WK.paintChrome(); return; }
  moving = setTimeout(done, MOVE + 60);
  Array.prototype.forEach.call(satz.children, function (x) {
    var from = old[x.dataset.key], to = x.getBoundingClientRect(), swap = verb && x.dataset.v === "o";
    if (from && !swap && (from.left !== to.left || from.top !== to.top)) x.animate([{ transform: "translate(" + (from.left - to.left) + "px," + (from.top - to.top) + "px)" }, { transform: "none" }], { duration: MOVE, easing: EASE });
    if (swap || !from) x.animate([{ clipPath: "inset(" + (dir > 0 ? "0 0 100% 0" : "100% 0 0 0") + ")", transform: "translateY(" + dir * .5 + "em)" }, { clipPath: "inset(-10% -5%)", transform: "none" }], { duration: 540, delay: 80, easing: EASE, fill: "backwards" });
    if (x.dataset.v !== "v" || !verb) return;
    // il verbo gira come un rullo; il margine compensa la larghezza, così le altre parole non vanno a capo nel frattempo
    x.animate([{ width: from.width + "px", marginRight: to.width - from.width + "px", backgroundColor: bg[0] }, { width: to.width + "px", marginRight: 0 }], { duration: 480, easing: EASE });
    var i = document.createElement("i");
    i.textContent = was; i.setAttribute("aria-hidden", "true"); x.appendChild(i);
    x.firstChild.animate([{ transform: "translateY(" + dir * 110 + "%)" }, { transform: "none" }], { duration: 560, easing: EASE });
    i.animate([{ transform: "none" }, { transform: "translateY(" + -dir * 110 + "%)" }], { duration: 560, easing: EASE, fill: "forwards" }).onfinish = function () { i.remove(); };
  });
  if (!verb) return;
  WK.$(".szgo").animate([{ backgroundColor: bg[1] }, {}], { duration: 480, easing: EASE });
  WK.$(".sztext").animate([{ opacity: 0, transform: "translateY(" + dir * 14 + "px)" }, { opacity: 1, transform: "none" }], { duration: 460, delay: 100, easing: EASE, fill: "backwards" });
}
function turn(id, dir) {
  if (id === current()) return;
  chosen = id;
  paint(dir, true);
}
function step(dir) { turn(DAY[(DAY.indexOf(current()) + dir + DAY.length) % DAY.length], dir); }

/* ---------------- righe di passaggio ---------------- */
function stopNote() { if (!noteT) return; clearTimeout(noteT); noteT = 0; }
function note(key) {
  var p = el("szp"), before = p.textContent, de = p.getAttribute("lang");
  stopNote();
  p.textContent = el("szsay").textContent = tr(key); p.removeAttribute("lang");
  noteT = setTimeout(function () { noteT = 0; if (!p.isConnected) return; p.textContent = before; if (de) p.setAttribute("lang", de); }, 3200);
}
function learned() { if (WK.lsGet(HINT, 0)) return; WK.lsSet(HINT, 1); var h = el("szhint"); if (h) h.remove(); }

Object.assign(WK.ACTIONS, {
  szword: function (p) {
    learned();
    if (p === "v") { step(1); return; }
    if (p === front) { note("home.sz.first"); return; }
    front = p; paint(1, false); note("home.sz.rule");
  },
  szgo: function (id) { turn(id, DAY.indexOf(id) > DAY.indexOf(current()) ? 1 : -1); },
  szother: function () { var id = current(); alt[id] = (alt[id] || 0) + 1; paint(1, false); }
});

/* ---------------- gesti ---------------- */
var from = null, swiped = false, wheelAt = 0, turnedAt = 0;
function here() { return WK.state.tab === "start" && !WK.sheet() && !el("streakView"); }
document.addEventListener("pointerdown", function (e) {
  swiped = false; from = null;
  // il bordo sinistro è del gesto "indietro" del telefono
  if (here() && e.isPrimary && !e.button && e.clientX > 20 && e.target.closest && e.target.closest("#satzhome")) from = [e.clientX, e.clientY];
});
document.addEventListener("pointermove", function (e) {
  if (!from || !e.isPrimary) return;
  var x = e.clientX - from[0], y = e.clientY - from[1], m = Math.abs(x) > Math.abs(y) ? x : y;
  if (Math.abs(m) < 34) return;
  from = null; swiped = true; learned(); step(m < 0 ? 1 : -1);
});
["pointerup", "pointercancel"].forEach(function (ev) { document.addEventListener(ev, function () { from = null; }); });
// dopo uno scorrimento il dito si alza su un pulsante: non è un tocco
document.addEventListener("click", function (e) { if (swiped && e.detail) { swiped = false; e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("wheel", function (e) {
  var now = Date.now(), quiet = now - wheelAt > 160;
  wheelAt = now;
  if (!here() || e.ctrlKey || Math.abs(e.deltaY) < 12 || el("satzhome").classList.contains("scrolls")) return;
  if (now - turnedAt < (quiet ? 420 : 1100)) return;      // un colpo di rotella, un verbo
  turnedAt = now; learned(); step(e.deltaY > 0 ? 1 : -1);
}, { passive: true });
document.addEventListener("keydown", function (e) {
  if (!here() || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  var dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (dir) { e.preventDefault(); learned(); step(dir); }
});

/* ---------------- nome ---------------- */
document.addEventListener("submit", function (e) {
  if (e.target.id !== "nickForm") return;
  e.preventDefault();
  store.prefs.nick = WK.el("nickInput").value.trim();
  store.prefs.nickAsked = true;
  WK.save("prefs"); WK.closeSheet();
  WK.render();
});
WK.ACTIONS.nickask = function () {
  WK.openSheet(WK.sheetHead(tr("home.nick.q")) + '<p class="setnote" style="margin:0">' + tr("home.nick.p") + '</p><form class="nickform" id="nickForm"><input id="nickInput" maxlength="24" autocomplete="nickname" placeholder="' + tr("home.nick.ph") + '" aria-label="' + tr("home.nick.ph") + '" />' +
    '<button class="btn" type="submit" style="flex:0 0 auto">' + tr("ok.save") + "</button></form>");
  WK.el("nickInput").focus();
};
WK.ACTIONS.nickskip = function () { store.prefs.nickAsked = true; WK.save("prefs"); WK.render(); };

// il saluto cambia con l'ora anche se l'app resta aperta
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible" && WK.state.tab === "start") WK.softRender();
});
});
