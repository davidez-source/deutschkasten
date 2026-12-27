/* Start: saluto, ripasso del giorno e le quattro sezioni, tutto in una schermata sola. */
(window.WK_MODULES = window.WK_MODULES || []).push(function (WK) {
"use strict";
var tr = WK.tr, esc = WK.esc, icons = WK.icons, store = WK.store;
var MODS = ["lesen", "hoeren", "schreiben", "sprechen"];

function greeting() {
  var h = new Date().getHours(), nick = store.prefs.nick;
  return tr(h >= 5 && h < 11 ? "home.morning" : h >= 11 && h < 18 ? "home.day" : "home.evening") + (nick ? ", " + nick : "") + "!";
}
function avatar() {
  var nick = store.prefs.nick;
  return '<button class="avatar" data-act="go" data-v="progressi" aria-label="' + tr("home.profile") + '">' + (nick ? esc(Array.from(nick)[0].toUpperCase()) : icons.user) + "</button>";
}
function safe(f) { try { return f ? f() : null; } catch (e) { console.error(e); return null; } }

function wordsCard() {
  var due = WK.dueItems().length, streak = store.stats.streak || 0, sm = WK.samCount ? WK.samCount() : 0;
  var h = '<section class="wgcard"><div class="wgtop"><button class="wghead" data-act="go" data-v="lessico">' + icons.woerter + "<b>" + tr("home.wg") + "</b></button>" +
    '<button class="wgstreak" data-act="streak" aria-label="' + tr("st.open") + '">' + (streak ? WK.flameHtml(streak) : '<span class="flame flame-idle" aria-hidden="true">' + icons.flame + "</span>") + "<b>" + streak + "</b></button></div>";
  h += due ? '<p class="wgdue"><b>' + due + "</b> " + tr("home.due", { n: due }) + "</p>" : '<p class="wgdue">' + tr("home.none") + "</p>";
  h += '<div class="wgbtns">' +
    (due ? '<button class="btn" data-act="startdue">' + tr("home.go") + "</button>" : "") +
    '<button class="btn ' + (due ? "ghost" : "") + '" data-act="startnew">' + tr("home.new") + "</button></div>";
  return h + '<div class="wglinks"><button data-act="go" data-v="lessico">' + tr("lx.title") + '</button><button data-act="go" data-v="uebungen">' + tr("ex.title") + "</button>" +
    (sm ? '<button data-act="go" data-v="sammlung">' + tr("sm.t") + "<i>" + sm + "</i></button>" : "") + "</div></section>";
}

// una riga sola: la cosa lasciata a metà più di recente
function resumeLine() {
  var r = MODS.map(function (id) { var x = safe(WK.home[id]); return x ? Object.assign({ id: id }, x) : null; }).filter(Boolean).sort(function (a, b) { return b.at - a.at; })[0];
  return r ? '<button class="homeline resume" style="--c:var(--c-' + r.id + ')" data-act="go" data-v="' + esc(r.v) + '"><em>' + tr("home.resume") + "</em><span>" + esc(r.title) + "</span>" + icons.next + "</button>" : "";
}
function tile(id) {
  if (!WK.views[id]) return "";
  var n = safe(WK.badge[id]) || 0;
  return '<button class="tile" style="--c:var(--c-' + id + ");--t:var(--t-" + id + ')" data-act="go" data-v="' + id + '"><span class="tileico">' + icons[id] + "</span><span><b>" + tr("tab." + id) + "</b><small>" + tr("home." + id + ".sub") + "</small></span>" +
    (n ? '<span class="tilebadge"><span aria-hidden="true">' + (n > 20 ? "20+" : n) + '</span><span class="sr">' + tr("home.badge", { n: n }) + "</span></span>" : "") + "</button>";
}

WK.views.start = function () {
  var date = new Date().toLocaleDateString(WK.i18n.locale(), { weekday: "long", day: "numeric", month: "long" });
  var h = WK.topbar(greeting(), date, { left: avatar(), back: false }) + '<div class="home">';
  if (!store.prefs.nick && !store.prefs.nickAsked) h += '<div class="homeline"><button class="homeask" data-act="nickask">' + tr("home.nick.q") + '</button><button data-act="nickskip" aria-label="' + tr("home.nick.skip") + '">✕</button></div>';
  return h + wordsCard() + resumeLine() + '<div class="tiles">' + MODS.map(tile).join("") + "</div></div>";
};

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
