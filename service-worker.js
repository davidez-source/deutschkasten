/* Deutschkasten — service worker: cache dell'app + notifiche */

const CACHE_NAME = "deutschkasten-shell-v7";
const SHELL_FILES = [
  "./index.html", "./modules.css", "./manifest.json", "./icon-192.png", "./icon-512.png", "./fonts/gloock-latin.woff2",
  "./js/i18n.js", "./js/sync.js", "./js/filter.js", "./js/doppelt.js", "./js/sammlung.js", "./js/home.js", "./js/grammatik.js", "./js/hoeren.js", "./js/lesen.js", "./js/pruefung.js",
  "./data/hoeren.json", "./data/hoeren-feed.json", "./data/lesen.json", "./data/lesen-feed.json",
  "./data/aufgaben.json", "./data/grammatik.json"
];
const TITLE = "Deutschkasten";

/* ------------------------------ cache ------------------------------ */

self.addEventListener("install", (event) => {
  // cache: "reload" = copie fresche dal sito, non quelle vecchie rimaste nel browser
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES.map((f) => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("deutschkasten-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // il lessico arriva sempre dalla rete, così le parole nuove compaiono subito (l'app ne tiene una copia sua)
  if (url.pathname.endsWith("vocab-data.json")) {
    event.respondWith(fetch(req, { cache: "no-store" }).catch(() => caches.match(req)));
    return;
  }

  // Prima la rete, così articoli, episodi e aggiornamenti arrivano subito; senza connessione
  // la copia salvata. Copertine e audio dei podcast stanno su altri siti: qui non passano e non si salvano.
  const page = req.mode === "navigate" || url.pathname.endsWith("index.html");
  if (page || /\.(js|css|json)$/.test(url.pathname)) {
    const key = page ? "./index.html" : url.origin + url.pathname;
    event.respondWith(
      fetch(req, page ? {} : { cache: "no-cache" })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(key, copy)).catch(() => {}));
          }
          return res;
        })
        .catch(() => caches.match(key).then((r) => r || Response.error()))
    );
    return;
  }

  event.respondWith(caches.match(req).then((cached) => cached || fetch(req)));
});

/* ------------------------------ stato condiviso con l'app ------------------------------ */
// L'app salva in IndexedDB l'ultimo giorno in cui hai fatto un'azione valida per la streak
// e quanti giorni di fila hai. Qui lo leggo per scegliere il testo della notifica.

function idbOpen() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("dk-sw", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function idbGet(key) {
  return idbOpen().then(
    (db) => new Promise((resolve, reject) => {
      const q = db.transaction("kv").objectStore("kv").get(key);
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => reject(q.error);
    })
  );
}
function idbSet(key, value) {
  return idbOpen().then(
    (db) => new Promise((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    })
  );
}

function dayString(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/* ------------------------------ testi predefiniti ------------------------------ */
// {n} = giorni di fila. I testi con {n} escono solo se la streak è di almeno 2 giorni.

// oggi NON hai ancora fatto nessuna azione che conta per la streak
const POOL_TODO = { it: [
  "📚 Ricordati di ripassare!",
  "🔥 Continua la tua streak di {n} giorni!",
  "💪 FORZA UOMOOO! IL TEDESCO NON ASPETTA!",
  "⏰ Bastano 5 minuti: una scheda e la giornata è salva!",
  "🚨 La tua streak di {n} giorni è in pericolo! Fai almeno un ripasso.",
  "🇩🇪 Oggi niente scuse: apri il Kasten e ripassa un po'.",
  "😤 Non lasciare che il tedesco vinca oggi!",
  "🧠 Una parola al giorno toglie il Nichtverstehen di torno!",
  "📖 Der, die o das? Vieni a scoprirlo!",
  "⭐ Un ripasso veloce adesso e poi sei libero/a!",
  "🥨 Il Kasten ha fame di ripassi. Dagli da mangiare!",
  "🎯 Una sessione piccola oggi vale più di una grande mai."
], de: [
  "📚 Denk ans Wiederholen!",
  "🔥 Halte deine Serie von {n} Tagen am Leben!",
  "💪 AUF GEHT’S! DEUTSCH WARTET NICHT!",
  "⏰ Fünf Minuten reichen: eine Karte, und der Tag ist gerettet!",
  "🚨 Deine Serie von {n} Tagen ist in Gefahr! Wiederhole wenigstens einmal.",
  "🇩🇪 Heute keine Ausreden: Mach den Kasten auf und wiederhole ein bisschen.",
  "😤 Lass Deutsch heute nicht gewinnen!",
  "🧠 Ein Wort am Tag hält das Nichtverstehen fern!",
  "📖 Der, die oder das? Finde es heraus!",
  "⭐ Jetzt kurz wiederholen, und dann hast du frei!",
  "🥨 Der Kasten hat Hunger auf Wiederholungen. Füttere ihn!",
  "🎯 Eine kleine Runde heute ist besser als eine große nie."
] };
// oggi hai GIÀ fatto un'azione valida: la notifica arriva comunque, ma ti invita a fare di più
const POOL_DONE = { it: [
  "🌟 Che ne dici di imparare altre parole nuove?",
  "💪 FORZA UOMOOO! DIVENTA UN TEDESCO NATIVO! Ripassa ancoraaaa",
  "🎉 Streak al sicuro per oggi! Un altro ripasso per fare il pieno?",
  "🧩 Il tuo l'hai già fatto: un quiz per divertirti?",
  "🚀 Sei in forma: perché non aggiungi qualche parola nuova?",
  "🏆 Oggi sei già a posto. Un ripasso bonus non fa mai male!",
  "🔥 {n} giorni di fila: continua così, campione!",
  "🍀 Bravo/a! Ancora cinque schede e domani sarà tutto più facile.",
  "🗣️ Prova a dire una frase in tedesco ad alta voce, adesso!",
  "📈 Ogni parola in più è un passo verso la certificazione!"
], de: [
  "🌟 Wie wäre es mit ein paar neuen Wörtern?",
  "💪 WEITER SO! BALD SPRICHST DU WIE EIN MUTTERSPRACHLER! Noch eine Runde!",
  "🎉 Die Serie ist für heute sicher! Noch eine Wiederholung obendrauf?",
  "🧩 Dein Pensum ist geschafft: ein Quiz zum Spaß?",
  "🚀 Du bist in Form: Warum nicht ein paar neue Wörter dazunehmen?",
  "🏆 Heute ist alles erledigt. Eine Bonusrunde schadet nie!",
  "🔥 {n} Tage in Folge: Weiter so!",
  "🍀 Super! Noch fünf Karten, und morgen wird alles leichter.",
  "🗣️ Sag jetzt einen deutschen Satz laut vor dich hin!",
  "📈 Jedes neue Wort ist ein Schritt zum Zertifikat!"
] };

function shuffleIdx(n) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Pesca a caso senza ripetere finché non sono usciti tutti i testi disponibili.
async function pickDefault(state) {
  const now = new Date();
  const todayStr = dayString(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const yesterdayStr = dayString(y);

  const done = state.lastDay === todayStr;
  const alive = done || state.lastDay === yesterdayStr; // streak ancora viva?
  const n = alive ? Number(state.streak) || 0 : 0;

  const lang = state.lang === "de" ? "de" : "it"; // la lingua scelta nelle impostazioni
  const poolName = (done ? "done" : "todo") + (lang === "de" ? ":de" : "");
  const pool = (done ? POOL_DONE : POOL_TODO)[lang];
  const usable = pool.map((t, i) => i).filter((i) => !pool[i].includes("{n}") || n >= 2);

  const memKey = "bag:" + poolName;
  let mem = (await idbGet(memKey).catch(() => null)) || { bag: [], last: -1 };
  let bag = mem.bag.filter((i) => usable.includes(i));
  if (!bag.length) {
    bag = shuffleIdx(pool.length).filter((i) => usable.includes(i));
    if (bag.length > 1 && bag[0] === mem.last) bag.push(bag.shift()); // non riproporre subito l'ultimo
  }
  const idx = bag.shift();
  await idbSet(memKey, { bag, last: idx }).catch(() => {});
  return pool[idx].replace(/\{n\}/g, String(n));
}

/* ------------------------------ notifiche push ------------------------------ */

async function handlePush(event) {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }

  let body;
  const state = (await idbGet("state").catch(() => null)) || {};
  if (data.kind === "test") {
    body = state.lang === "de" ? "✅ Testbenachrichtigung: Alles funktioniert!" : "✅ Notifica di prova: tutto funziona!";
  } else if (data.kind === "custom" && data.text) {
    body = data.text;
  } else {
    body = await pickDefault(state);
  }

  await self.registration.showNotification(TITLE, {
    body,
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: data.id || "dk",
    renotify: true,                    // suona anche se quella di ieri è ancora nella tendina
    data: { url: "#ripasso" },
  });
}

self.addEventListener("push", (event) => {
  event.waitUntil(handlePush(event));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = self.registration.scope + ((event.notification.data && event.notification.data.url) || "");
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
