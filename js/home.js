/* Start: saluto, ripasso del giorno e novità dei quattro moduli. */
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

function wordsCard() {
  var due = WK.dueItems().length, streak = store.stats.streak || 0;
  var h = '<section class="wgcard"><div class="wgtop"><button class="wghead" data-act="go" data-v="lessico">' + icons.book + "<b>" + tr("home.wg") + "</b></button>" +
    '<button class="wgstreak" data-act="streak" aria-label="' + tr("st.open") + '">' + (streak ? WK.flameHtml(streak) : '<span class="flame flame-idle" aria-hidden="true">' + icons.flame + "</span>") + "<b>" + streak + "</b></button></div>";
  h += due ? '<p class="wgdue"><b>' + due + "</b> " + tr("home.due", { n: due }) + "</p>" : '<p class="wgdue calm">' + tr("home.none") + "</p>";
  h += '<div class="wgbtns">' +
    (due ? '<button class="btn" data-act="startdue">' + tr("home.go") + "</button>" : "") +
    '<button class="btn ' + (due ? "ghost" : "") + '" data-act="startnew">' + tr("home.new") + "</button></div>";
  h += '<button class="wgmore" data-act="go" data-v="lessico"><span>' + tr("home.area") + "</span>" + icons.next + "</button></section>";
  return h;
}

function moduleBox(id) {
  var info = null;
  try { info = WK.home[id] && WK.home[id](); } catch (e) { console.error(e); }
  if (!WK.views[id]) return "";
  info = info || {};
  var h = '<section class="modbox" style="--c:var(--c-' + id + ')"><button class="modhead" data-act="go" data-v="' + id + '"><span class="modico">' + icons[id] + "</span>" +
    "<span class=\"modt\"><b>" + tr("tab." + id) + "</b><small>" + tr("home." + id + ".sub") + "</small></span>" +
    (info.badge ? '<span class="modbadge">' + esc(info.badge) + "</span>" : "") + '<span class="exgo">' + icons.next + "</span></button>";
  if (info.item) {
    var i = info.item, inner = "<em>" + esc(i.label) + "</em><span><b>" + esc(i.title) + "</b>" + (i.sub ? "<small>" + esc(i.sub) + "</small>" : "") + "</span>";
    h += i.url ? '<a class="moditem" href="' + esc(i.url) + '" target="_blank" rel="noopener noreferrer" data-read="' + esc(i.id) + '">' + inner + "</a>"
      : '<button class="moditem" data-act="' + (i.act || "go") + '" data-v="' + esc(i.v) + '" data-id="' + esc(i.id || "") + '">' + inner + "</button>";
  }
  return h + "</section>";
}

WK.views.start = function () {
  var date = new Date().toLocaleDateString(WK.i18n.locale(), { weekday: "long", day: "numeric", month: "long" });
  var h = WK.topbar(greeting(), date, { left: avatar(), back: false });
  if (!store.prefs.nick && !store.prefs.nickAsked) {
    h += '<form class="nickcard" id="nickForm"><b>' + tr("home.nick.q") + "</b><p>" + tr("home.nick.p") + '</p><div class="two"><input id="nickInput" maxlength="24" autocomplete="nickname" placeholder="' + tr("home.nick.ph") + '" aria-label="' + tr("home.nick.ph") + '" />' +
      '<button class="btn" type="submit" style="flex:0 0 auto">' + tr("ok.save") + '</button></div><button class="linkbtn" type="button" data-act="nickskip">' + tr("home.nick.skip") + "</button></form>";
  }
  h += wordsCard();
  h += '<h2 class="section-h">' + tr("home.news") + '</h2><div class="modlist">' + MODS.map(moduleBox).join("") + "</div>";
  return h;
};

document.addEventListener("submit", function (e) {
  if (e.target.id !== "nickForm") return;
  e.preventDefault();
  store.prefs.nick = WK.el("nickInput").value.trim();
  store.prefs.nickAsked = true;
  WK.save("prefs");
  WK.render();
});
WK.ACTIONS.nickskip = function () { store.prefs.nickAsked = true; WK.save("prefs"); WK.render(); };

// il saluto cambia con l'ora anche se l'app resta aperta
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible" && WK.state.tab === "start") WK.softRender();
});
});
