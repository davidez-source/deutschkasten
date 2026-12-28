# Deutschkasten – guida per chi lo gestisce

Un'app sola per il lessico e per il B1. La voce «Wörter» della barra in basso contiene tutto il Wortschatzkasten (Lessico, Ripasso, Esercizi) più la grammatica; le altre voci preparano all'esame. L'iniziale del nome, in alto a sinistra in ogni pagina principale, apre l'area personale: Progressi, Raccolta e Impostazioni. Parole e progressi sono gli stessi in tutta l'app.

Il Wortschatzkasten della classe resta un'app a parte, con il suo indirizzo e la sua icona. Da lì arrivano soltanto le parole (vedi «Le parole della classe»): quest'app non scrive mai niente sul suo sito.

Per portare qui i propri progressi, una volta sola: Wörter → «Usavi il Wortschatzkasten?» spiega i passaggi. Lo stesso si fa dall’area personale → Impostazioni → Backup → «Importa un backup». È una copia, non un collegamento: per usare ancora tutte e due le app c'è la sincronizzazione, spiegata in `sync/GUIDA-SYNC.md`. Il contrario non è possibile: il Wortschatzkasten rifiuta i backup di quest'app.

## Provarlo sul computer

L'app va aperta da un indirizzo `http://`, non con un doppio clic sul file.

```bash
python3 -m http.server 8080
```

Lancialo dalla cartella del progetto, aspetta la scritta «Serving HTTP» (può metterci mezzo minuto) e apri `http://localhost:8080`. I dati di prova restano in quel browser e non toccano quelli del telefono.

## Dove sta cosa

| File | Contenuto |
|---|---|
| `index.html` | base dell'app: lessico, ripasso, quiz, progressi, impostazioni, backup, temi |
| `js/home.js` | schermata Start: la frase, i sei verbi e che cosa propone ognuno |
| `js/lesen.js`, `js/hoeren.js` | Lesen (con il lettore) e Hören |
| `js/filter.js` | filtri di Lesen e Hören: livello e chip |
| `js/doppelt.js` | parole doppie: le riconosce quando raccogli o importi, e le unisce nel Lessico |
| `js/sammlung.js` | raccolta di parole e frasi, richiesta per l'IA, importazione |
| `js/pruefung.js` | Schreiben e Sprechen |
| `js/grammatik.js` | corso di grammatica: lezioni, prove di unità, ripasso misto |
| `js/sync.js`, `sync/` | sincronizzazione con il Wortschatzkasten: parte nell'app, server e guida |
| `js/i18n.js` | tutti i testi dell'interfaccia, in italiano e tedesco |
| `modules.css` | aspetto dei moduli, colori delle cinque sezioni (`--c-lesen`, `--t-lesen` …) e dei sei verbi di Start (`--sz-bg` …, chiari e scuri) |
| `fonts/` | Gloock, il carattere della frase su Start (© The Gloock Project Authors, licenza SIL OFL 1.1) |
| `vocab-data.json` | parole della classe: le aggiorna l'automatismo, si possono correggere anche a mano |
| `tools/vocab-klasse.json` | promemoria dell'automatismo delle parole: non modificarlo a mano |
| `data/aufgaben.json` | tracce di Schreiben e Sprechen |
| `data/grammatik.json` | corso di grammatica: 6 unità, 24 lezioni |
| `data/hoeren.json` | podcast, episodi scelti, parole e quiz |
| `data/lesen.json` | fonti degli articoli |
| `data/*-feed.json` | novità dai feed: li scrive l'automatismo, non modificarli a mano |

Quando aggiungi un **file** nuovo, mettilo anche nell'elenco `SHELL_FILES` di `service-worker.js` e aumenta il numero in `CACHE_NAME`. Per modificare file che ci sono già non serve.

## Aggiungere una traccia

Per chiunque usi l'app: un blocco in più in `tasks` dentro `data/aufgaben.json`.

```json
{
  "id": "set2-s1", "set": "set2", "skill": "schreiben", "type": 1,
  "title": "Titolo", "kind": "E-Mail an eine Freundin", "diff": 2, "min": 20, "words": 80,
  "text": [{ "p": "Paragrafo" }, { "ul": ["Punto 1", "Punto 2"] }, { "p": "Consegna" }],
  "topics": ["Sentimenti"], "gram": ["perfekt", "nebensatz"]
}
```

- `skill`: `schreiben` o `sprechen`. `type`: Aufgabe 1, 2 o 3. `diff`: da 1 a 3.
- `topics`: nomi degli argomenti come in `vocab-data.json`. `gram`: codici delle schede in `data/grammatik.json`. Creano i rimandi al ripasso.
- Se un gruppo ha tutte e tre le Aufgaben e compare in `sets`, l'app crea da sola la prova completa.
- Per Sprechen 2 si può aggiungere `slides`, l'elenco dei titoli delle cinque diapositive.

Solo per sé: Schreiben o Sprechen → «+ Aggiungi una traccia». Resta sul telefono e nel backup.

**Diritti d'autore:** se il repository è pubblico, le tracce ufficiali di Goethe-Institut e ÖSD non possono starci: usa tracce scritte da te e aggiungi quelle ufficiali solo come tracce personali.

## Le parole della classe

Quattro volte al giorno `tools/update_vocab.py` legge il file pubblico `vocab-data.json` del Wortschatzkasten e aggiorna quello di qui:

- una parola nuova o corretta dalla classe arriva anche qui;
- una parola tolta dalla classe si toglie anche qui;
- una parola corretta o aggiunta solo qui resta com'è, finché la classe non tocca la stessa parola.

Se il file della classe è rotto, o se ne manca più del 10%, non cambia niente e la scheda *Actions* mostra un avviso. Il codice (`id`) di una parola non va cambiato: ci sono agganciati i progressi.

Per staccarsi dalla classe basta togliere il passo «Leggi le parole della classe» da `.github/workflows/feeds.yml`.

## Podcast, episodi e articoli

- **Automatismo:** `.github/workflows/feeds.yml` legge i feed quattro volte al giorno e salva titoli, anteprime e link. Dopo la pubblicazione controlla nella scheda *Actions* di GitHub che «Aggiorna podcast, articoli e parole» sia attivo e avvialo una volta con *Run workflow*. Se il salvataggio viene rifiutato: *Settings → Actions → General → Workflow permissions → Read and write*.
- **Un podcast per tutti:** aggiungi un blocco in `podcasts` di `data/hoeren.json` con `id`, `title`, `url`, `feed`, `cover`, `cats`, `level` e le descrizioni `it` e `de`.
- **Un podcast solo per sé:** Hören → «Podcast e feed» → «+ Podcast». Alcuni siti non permettono la lettura dal browser: in quel caso l'app lo dice e gli episodi si aggiungono a mano.
- **Una fonte di articoli:** un blocco in `sources` di `data/lesen.json`. Con `"frame": true` l'articolo si apre dentro l'app: mettilo solo se il sito lo permette (se la pagina resta bianca, toglilo). Senza, l'app mostra una pagina di appoggio con il link e la stessa barra per raccogliere parole.
- **Notizie di ogni giorno:** `"daily": true` su un podcast lo mette nel riquadro «Ogni giorno, in tedesco semplice». `"links": true` è per i video che si guardano solo sul sito.
- **Livelli:** uno solo (`"B1"`) o due (`"A2-B1"`). Con due, il contenuto compare in entrambi i filtri.
- Nel repository entrano solo titoli, descrizioni e link. Mai audio, trascrizioni o articoli interi.

## Quiz di ascolto

I quiz si basano su una trascrizione, mai sul titolo. Nella pagina di un episodio, «Prepara il quiz» crea la richiesta per un'IA partendo dalla trascrizione che incolli. Al ritorno l'app scarta le domande la cui citazione non compare nel testo.

## La raccolta

Mentre legge o ascolta, chi usa l'app mette da parte parole e frasi grezze. «Copia tutto per l'IA» copia l'elenco insieme alla richiesta, con i campi da compilare e un file d'esempio. Il file che l'IA restituisce si importa dalla stessa pagina o da Impostazioni → Backup, con anteprima. Il testo della richiesta è in `js/i18n.js`, alle righe `sm.ai`.

## Parole doppie

Una parola che c'è già viene fermata tre volte: quando la si raccoglie, nella richiesta per l'IA (che riceve l'elenco delle parole presenti) e nell'anteprima dell'importazione. `js/doppelt.js` riconosce anche plurali, forme femminili, tempi del verbo, «sich», «etwas» e la preposizione. Le parole solo simili (altro articolo, altra categoria, altra traduzione) restano fuori finché chi usa l'app non decide.

I doppioni già presenti, compresi quelli che nascono quando la classe aggiunge una parola inserita prima a mano, si uniscono da Lessico o da Impostazioni → Lessico e dati → «Controllo doppioni». Resta la scheda della classe, con note, esempi e ripassi di tutte e due.

## Correzioni di Schreiben

Il riquadro che l'IA restituisce contiene anche il testo corretto, sempre come ultima voce. Le parti in grassetto le calcola l'app confrontandolo con il testo di partenza: all'IA si chiede di non segnare nulla. Per le prove valutate prima c'è una richiesta breve nella pagina della prova. Tutte le prove svolte sono in Schreiben (o Sprechen) → «Le tue prove».

## Corso di grammatica

L'ordine delle lezioni è quello degli elenchi `topics` dentro `units`, in `data/grammatik.json`. Una lezione è superata dall'80% in su. Anche la prova dell'unità con l'80% rende superate le sue lezioni. Il codice (`id`) di una lezione non va cambiato: collega risultati salvati e tracce d'esame.

## Tradurre o correggere un testo

In `js/i18n.js` ogni riga è `"chiave": ["italiano", "tedesco"]`. Il segno `|` separa singolare e plurale; le parti fra graffe, come `{n}`, vanno lasciate.

Restano nella lingua originale:

- i contenuti didattici (vocaboli, esempi, tracce, titoli di articoli e podcast);
- il nome dell'app e le scorciatoie dell'icona, che stanno in `manifest.json` e valgono per tutti;
- le finestre del telefono o del browser (permessi, scelta dei file);
- parole, note e argomenti scritti da chi usa l'app.

## Backup

Il file di backup ora contiene anche Lesen, Hören, Schreiben, Sprechen e grammatica. I backup del Wortschatzkasten si possono importare.

## Notifiche

Promemoria ogni giorno all'ora che scegli: Impostazioni → Notifiche programmate. Le spedisce un server in comune con la copia del Wortschatzkasten, separato da quello della classe. Come funziona e come si aggiorna: `push/GUIDA-NOTIFICHE.md`.

## Da rivedere con chi insegna

- Le 24 lezioni di grammatica e i 192 esercizi in `data/grammatik.json` (12 lezioni sono nuove), e l'ordine del corso.
- I livelli da A2 a C1 di podcast e articoli: sono stime.
- Le 30 domande dei quiz di ascolto e le 279 parole abbinate agli episodi.
- I pesi della prova completa di Schreiben (40/40/20).
