# Sincronizzare Deutschkasten e Wortschatzkasten

Le due app restano separate e si scambiano le parole tramite un piccolo server. Chi vuole usarla crea un codice in un'app e lo scrive nell'altra: Impostazioni → Sincronizzazione. Per chi non inserisce un codice non cambia niente.

Il server è online su <https://kasten-sync.davide-zuccolo09.workers.dev>. Se `SYNC_URL` in `index.html` è vuoto, la voce «Sincronizzazione» non compare.

## Cosa si scambiano

- **Sì:** parole aggiunte, argomenti, segni «Da studiare», correzioni e parole eliminate, ripassi, streak, statistiche e tempo di studio.
- **No:** tema, lingua, notifiche, backup, e tutto ciò che riguarda Lesen, Hören, Schreiben, Sprechen e grammatica.

L'app controlla il server all'apertura, quando ci si torna, pochi secondi dopo ogni modifica e ogni 20 secondi mentre è aperta. Senza rete si lavora normalmente: i dati si uniscono dopo.

## Come si uniscono i dati

- Al primo collegamento vale il numero più alto delle due app; poi i conteggi si sommano.
- Di una parola vale l'ultimo ripasso.
- Una modifica o una cancellazione fatta da una parte passa all'altra. Se la stessa parola è stata cancellata da una parte e corretta dall'altra, resta.
- Prima del collegamento ogni app salva una copia: «Annulla l'ultimo ripristino», in Impostazioni → Backup, la rimette e scollega quell'app.
- «Cancella tutti i miei dati» scollega l'app e cancella solo lì.
- Se «Nuove parole ogni giorno» è attivo in tutte e due le app, ognuna aggiunge le sue: conviene tenerlo in una sola.

## Il server

Per aggiornarlo dopo una modifica a `worker.js`, da questa cartella:

```bash
npx wrangler deploy
```

Per rifarlo da capo su un altro account, dal sito di Cloudflare: serve un account. Il piano gratuito dovrebbe bastare; i limiti sono su <https://developers.cloudflare.com/workers/platform/pricing/>. I nomi dei menu possono cambiare.

1. In *Storage & Databases → D1* crea un database, per esempio `kasten-sync`.
2. In *Workers & Pages* crea un Worker, per esempio `kasten-sync`, e sostituisci il suo codice con quello di `sync/worker.js`.
3. Nelle impostazioni del Worker aggiungi un collegamento (*Binding*) di tipo D1 chiamato `DB` che punta a quel database. La tabella si crea da sola.
4. Copia l'indirizzo del Worker, che finisce con `.workers.dev`, in `SYNC_URL` dentro `index.html` di tutte e due le app.

I siti ammessi sono scritti all'inizio di `sync/worker.js`. Se un'app cambia indirizzo, aggiornali lì oppure nella variabile `ORIGINS` del Worker.

## Sicurezza

- I dati sono cifrati nell'app (AES-GCM). Il server conserva un pacchetto illeggibile per ogni codice e non conosce né il codice né chi lo usa.
- Chi ha il codice può leggere e cambiare i progressi. Se finisce in mani sbagliate: «Chiudi e cancella dal server», poi crea un codice nuovo.
- Un codice non usato per 400 giorni si cancella dal server. I dati nelle app restano.

## Provarlo sul computer

```bash
node sync/prova-locale.mjs
```

Le app aperte da `localhost` o `127.0.0.1`, sulle porte 8765, 8766, 8767 o 8080, trovano da sole questo server di prova. I dati spariscono quando lo chiudi.

## La copia del Wortschatzkasten

Sta su <https://davidez-source.github.io/wortschatzkasten/>. È l'app della classe con in più la sincronizzazione. Legge le parole dal sito della classe, senza scriverci. Le notifiche passano dallo stesso server di Deutschkasten (`push/GUIDA-NOTIFICHE.md`), perché quello della classe accetta solo il sito della classe.

## Se un giorno la vuole anche l'app della classe

`js/sync.js` è identico nelle due app. Nel Wortschatzkasten sta accanto a `index.html` e si chiama `sync.js`. Oltre a quel file servono circa 35 righe in `index.html` e due ritocchi in `service-worker.js`. Quando `sync.js` cambia va aumentato il numero di `CACHE_NAME`, altrimenti i telefoni tengono la versione vecchia.
