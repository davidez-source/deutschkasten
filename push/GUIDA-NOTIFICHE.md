# Notifiche di Deutschkasten e del Wortschatzkasten

Le due app usano lo stesso server, `kasten-push`, separato da quello della sincronizzazione. Ogni app ha i suoi promemoria: se imposti la stessa ora in tutte e due arrivano due notifiche, quindi conviene usarne una sola.

## Usarle

Impostazioni → Notifiche programmate → «Attiva le notifiche su questo telefono», poi «+ Aggiungi notifica». «Prova» ne manda una subito.

- **iPhone:** serve iOS 16.4 o più recente e l'app aggiunta alla schermata Home. Va fatto per ognuna delle due app.
- **Android e computer:** basta il browser. Sul computer le notifiche arrivano quando il browser è in funzione.
- Al massimo 8 promemoria per app. L'ora segue il fuso del telefono e si aggiorna quando apri l'app.
- A telefono spento la notifica aspetta fino a tre ore, poi si perde.
- Il testo «predefinito» dipende da cosa hai fatto oggi in quell'app. Quello fatto nell'altra conta dopo che l'app si è aperta e sincronizzata.

## Cosa sa il server

Per ogni telefono: l'indirizzo push dato dal browser, il fuso orario, gli orari e i testi scritti a mano. Niente nomi, parole o progressi. A differenza della sincronizzazione, gli orari e i testi **non** sono cifrati nel database: chi gestisce il server può leggerli. Durante l'invio sono cifrati, e Google o Apple non li vedono.

«Disattiva» cancella il telefono dal server. Si cancella da solo anche quando il browser dice che l'iscrizione non vale più, o dopo 400 giorni senza aprire l'app.

## Il server

Per aggiornarlo dopo una modifica a `worker.js`, da questa cartella:

```bash
npx wrangler deploy
```

Un timer parte ogni minuto. Nel piano gratuito di Cloudflare un giro può spedire al massimo 50 messaggi: il server serve 25 telefoni al minuto e lascia gli altri al minuto dopo. I limiti sono su <https://developers.cloudflare.com/workers/platform/limits/>.

Per rifarlo da capo su un altro account:

1. `node chiavi.mjs` crea le chiavi. Copia quella stampata in `VAPID_PUBLIC_KEY`, in `wrangler.toml` e in `index.html` delle due app.
2. `npx wrangler d1 create kasten-push` crea il database. Copia il suo codice in `database_id`, in `wrangler.toml`.
3. `npx wrangler deploy` pubblica il server. Copia il suo indirizzo in `PUSH_SERVER_URL`, in `index.html` delle due app.
4. `npx wrangler secret put VAPID_PRIVATE_KEY` chiede la chiave privata, che sta in `.dev.vars`.

La chiave privata non va mai su GitHub: `.dev.vars` è escluso. Se cambi le chiavi, su ogni telefono bisogna disattivare e riattivare le notifiche.

I siti ammessi sono scritti all'inizio di `worker.js`. Se un'app cambia indirizzo, aggiornali lì.

## Provarlo sul computer

```bash
node push/prova.mjs
```

Controlla cifratura, orari, ora legale ed errori, senza rete. Per provare le app da `localhost`, avvia il server da questa cartella:

```bash
npx wrangler dev --port 8791 --test-scheduled
```

In locale il timer non parte da solo: per farlo scattare apri <http://localhost:8791/__scheduled>.
