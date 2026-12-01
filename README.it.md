<p align="center"><img src="docs/images/logo.png" width="128" alt="Icona di Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · **Italiano** · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — un editor video leggero per macOS per tagliare, rifinire e completare · by pathcosmos

**Unisci più video, taglia quello che non serve, metti la musica al posto dell'audio originale, uniforma i colori in automatico e codifica — tutto in un'unica schermata, in un editor video leggero per macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=scarica&style=for-the-badge" alt="Scarica l'ultima versione"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Scarica l'ultima versione (.dmg)</a></b><br>Mac con Apple Silicon · macOS 13 o successivo · firmata con Developer ID e notarizzata da Apple · gratuita (MIT)</p>

Nella pagina della release, scarica `Dadumi_<version>_aarch64.dmg` sotto **Assets**. ffmpeg è incluso nell'app, quindi non c'è nient'altro da installare. Per l'installazione e i permessi richiesti al primo avvio, vedi [Installazione e primo avvio](#installazione-e-primo-avvio).

Dadumi è nata per il lavoro ripetitivo di trasformare "tanti file registrati → un solo video pronto da caricare", come le riprese di un viaggio o di guida. I passaggi che in un editor pesante ripeteresti ogni volta — creare un clip composto, tagliare, eliminare la traccia della voce, unire i brani e adattarli alla durata del video, correggere il colore in automatico, aggiungere alla coda di rendering — si riducono a pochi clic.

![Finestra principale di Dadumi](docs/images/main.jpg)

> A sinistra: modalità di output, elenco dei clip (compresi i composti) ed elenco musicale · Al centro: anteprima con correzione colore e un'unica timeline (tracce video e musica) · A destra: impostazioni di output e coda di codifica
>
> Le schermate mostrano l'interfaccia in coreano. L'app può essere mostrata in 16 lingue — vedi [Lingua](#lingua).
>
> Questo README è tradotto dalle versioni coreana e inglese e non è ancora stato rivisto da un madrelingua.

---

## In breve

| Cosa facevi (in un editor tipico) | In Dadumi |
|---|---|
| Mettere i file sulla timeline e raggrupparli in un clip composto | Trascini dentro i file e vengono uniti in ordine; "Tutto in un composto" li trasforma in un unico clip |
| Tagliare con la lama, eliminare, poi chiudere lo spazio vuoto | Tagli con `B` e premi `Delete` — il segmento successivo scorre avanti da solo |
| Raggruppare di nuovo in un composto | Usi di nuovo "Crea composto" e i segmenti divisi vengono riuniti |
| Eliminare la traccia della voce originale | Per impostazione predefinita l'audio originale viene rimosso e si usa solo la musica. Puoi anche mantenere l'audio originale e mixarlo con la musica (con controllo del volume) |
| Unire i brani e tagliarli sulla durata del video | La musica riempie il video nell'ordine dell'elenco o in ordine casuale (ripetendosi se serve) e viene tagliata alla fine del video; scegli un brano iniziale; dissolvenza in entrata e in uscita |
| Fare clic sul pulsante "Auto" della correzione colore | Una correzione fissa per clip (file o composto), 6 stili |
| Esportare ogni file separatamente | Modalità di output "Uno per clip" — un video per clip con la stessa musica e le stesse impostazioni |
| Aggiungere alla coda di rendering e codificare | Aggiungi alla coda → codifica hardware, con la qualità regolata in automatico per ogni video |

---

## Funzioni

### 1. Montaggio — un'unica timeline

- I file video che aggiungi vengono uniti in ordine in un'unica timeline. Cambia l'ordine dei clip con ↑ ↓ nell'elenco.
- **Lama (`B`)**: divide il segmento all'indicatore di riproduzione.
- **Eliminazione con chiusura (`Delete`)**: eliminando il segmento selezionato, i segmenti successivi scorrono avanti e vengono riprodotti subito dopo.
- **Taglio di un intervallo (`I` / `O`)**: segna un inizio e una fine ed elimina solo quell'intervallo in un colpo.
- **Rifilare i segmenti**: trascina una delle due estremità di un segmento per cambiarne la durata.
- **Filmstrip**: ogni segmento sulla traccia video mostra piccole immagini delle sue scene (la sottile striscia in alto mantiene il colore del file). Passa il puntatore sulla timeline per vedere subito sopra la scena e il tempo in quel punto; compare anche mentre trascini, così vedi dove sei prima che l'originale 4K si aggiorni. Le immagini vengono create in background in due fasi quando aggiungi un file. Prima le **parti usate dalla timeline** (più 5 secondi attorno a ogni segmento) ricevono circa 40 immagini per file, saltando direttamente a quei punti (15–25 secondi per file anche per un originale 4K di 30 minuti su una scheda SD). Quando tutti i file hanno finito questa fase, l'intero file viene letto in ordine per creare un'immagine ogni 2 secondi (vengono letti solo i fotogrammi chiave: circa 1 secondo per minuto di 4K sull'SSD interno, oltre 20 minuti per un originale di 30 minuti su scheda SD). Le immagini compaiono appena sono pronte, e i punti che non ne hanno ancora una mantengono la semplice barra nel colore del clip. Se allunghi un segmento su una parte senza immagini, quella parte torna a essere creata per prima. Le immagini pronte vengono conservate nella cartella cache dell'app (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`), così la volta successiva compaiono subito. Quelle non usate da 60 giorni, e tutto ciò che supera 1 GB, vengono rimosse all'avvio dell'app.
- **Clip composto**: raggruppa i segmenti scelti (anche da più file) o l'intera timeline in un unico clip. Appare come una sola riga nell'elenco a sinistra e viene spostato, rimosso e corretto nel colore come un'unica unità. Al suo interno puoi ancora dividere ed eliminare, e usando di nuovo "Crea composto" i segmenti divisi vengono riuniti. È un'unione definitiva per la codifica, quindi **non può essere separato** (si può annullare solo un composto appena creato); Dadumi spiega prima cosa cambierà e chiede conferma.
- **Modalità di output**: con due o più clip, scegli sopra l'elenco a sinistra tra **Unisci in uno** (l'intera timeline come un unico video) e **Uno per clip** (un video per clip con la stessa musica e le stesse impostazioni). La scelta viene salvata nel file di progetto e "Aggiungi alla coda" crea le operazioni in questo modo. Ogni operazione in coda mostra da quale progetto proviene e come (con Uno per clip, di quale clip si tratta).
- Fai clic su un segmento per selezionarlo, `Shift`/`⌘`-clic per selezionarne più di uno, clic destro per un menu.
- Annulla / Ripeti (`⌘Z` / `⇧⌘Z`).

![Filmstrip della timeline e anteprima della posizione](docs/images/timeline-preview.jpg)

> Ogni segmento sulla traccia video mostra un filmstrip delle scene in quel punto (fascia con il colore del file in alto, il composto selezionato bordato di bianco), con sotto la traccia musicale e la sua forma d'onda. La scena e il tempo (0:55.21) sotto il puntatore del mouse compaiono subito sopra la timeline

### 2. Musica — sostituisce o si mixa all'audio originale, adattata alla durata

![Pannello musica e timeline](docs/images/music.jpg)

> Ordine casuale con un brano iniziale (brano 1), l'ordine di riproduzione effettivo (1 → 2), uniformazione del volume per brano (LUFS), l'avviso che il brano 2 viene tagliato a 4:09 e il brano 3 non viene usato, e la traccia musicale con le forme d'onda sulla timeline

- Per impostazione predefinita l'audio originale del video viene rimosso e si aggiunge solo la musica. Attiva **Mantieni audio originale** per mantenere l'audio originale e mixarlo con la musica; imposta il volume di ciascuno tra 0–200% (doppio clic su un cursore per tornare al 100%). Puoi anche mantenere solo l'audio originale, senza musica. Le parti provenienti da file originali senza audio vengono riempite di silenzio.
- I brani vengono uniti nell'ordine dell'elenco e, se la musica è più corta del video, **si ripete dal primo brano per coprirlo** (si può disattivare).
- **Casuale**: con due o più brani, scegli "Ordine dell'elenco / Casuale". L'ordine casuale mescola tutti i brani una volta per giro, quindi ogni altro brano viene riprodotto una volta prima che un brano torni, e lo stesso brano non viene mai riprodotto due volte di fila (con un solo brano, quel brano si ripete). L'ordine mescolato viene salvato nel progetto, così timeline, informazioni e risultato codificato coincidono, e il pannello musica mostra l'ordine di riproduzione effettivo. "Rimescola" crea un nuovo ordine. Con la modalità di output "Uno per clip", ogni video riceve un ordine diverso. Il taglio sulla durata del video funziona come per l'ordine dell'elenco.
- **Brano iniziale**: il pulsante "Inizio" su ogni brano sceglie il brano che parte all'inizio del video. Sia in ordine dell'elenco sia in ordine casuale, il video inizia con quel brano e il resto del primo giro viene riempito con gli altri brani (il brano iniziale non torna subito). Dal giro successivo, il brano iniziale si ripete come tutti gli altri.
- La musica viene tagliata dove finisce il video. L'inizio ha una **dissolvenza in entrata** e la fine una **dissolvenza in uscita**, ciascuna con la propria durata in secondi (predefinito: entrata 0 s · uscita 3 s). Gli intervalli delle dissolvenze sono mostrati più scuri sulla traccia musicale della timeline.
- Attiva **Uniforma il volume di ogni brano** per misurare il volume di ogni brano e portarli tutti a -16 LUFS. L'elenco mostra di quanto viene alzato o abbassato ogni brano, e i picchi forti dei brani alzati vengono limitati per evitare distorsioni (fino a +15 dB).
- Se la musica è più lunga del video, il pannello musica indica **quale brano viene tagliato e a che punto** e quali brani non vengono usati (ogni brano è segnato con "Tagliato a …" o "Non usato"). Se è più corta, indica quanti giri si ripete oppure, con la ripetizione disattivata, quanti secondi di silenzio restano alla fine.
- La traccia musicale sotto la timeline mostra fin dove arriva ogni brano e la sua **forma d'onda (volume)**. Un brano che viene tagliato ha una linea arancione sull'estremità destra. Le forme d'onda richiedono qualche secondo la prima volta, poi vengono salvate.
- Quando aggiungi musica, **anche la riproduzione dell'anteprima la riproduce**: i brani posizionati sulla traccia musicale della timeline suonano al loro posto, con le stesse dissolvenze, lo stesso volume della musica e la stessa uniformazione del volume per brano della codifica. Se l'audio originale è rimosso senti solo la musica; se è mantenuto senti entrambi mixati. Senza musica senti l'audio originale. (Le impostazioni sopra il 100% vengono ridotte insieme nell'anteprima per mantenere lo stesso equilibrio; la limitazione dei picchi c'è solo nel risultato codificato.)
- **Ascolto dei brani dall'elenco musicale**: il pulsante ▶ su ogni brano riproduce solo quel brano dall'inizio. Si ascolta un solo brano alla volta (facendo clic su un altro si ferma il primo), e un nuovo clic (■) lo ferma. Il pulsante è disattivato per i brani il cui file manca.
  - **Barra di avanzamento**: sotto il brano in riproduzione vedi la sua forma d'onda completa, la parte già riprodotta e il tempo (`0:14 / 2:30`). Fai clic sulla barra per saltare a quel punto.
  - **Ascolta il taglio**: il brano che viene tagliato alla fine del video ha un pulsante "Ascolta il taglio a 0:30". Riproduce da 10 secondi prima del taglio (o dall'inizio della dissolvenza in uscita, se è più lunga), con la stessa dissolvenza della codifica, e si ferma al taglio. La barra segna il taglio con una linea arancione e scurisce ciò che viene dopo. Così puoi verificare subito che l'ultimo brano non finisca in modo brusco.
  - **Volume uniformato**: con "Uniforma il volume di ogni brano" attivo, ogni brano viene riprodotto al suo livello uniformato. Un lettore non può superare il 100%, quindi se un brano deve essere alzato, tutti i brani vengono abbassati della stessa proporzione e le differenze tra i brani restano come nella codifica.
  - **Separato dall'anteprima**: l'ascolto dall'elenco mette in pausa l'anteprima principale, e la riproduzione dell'anteprima ferma l'elenco, quindi i due non si sovrappongono mai.

![Ascolto di un brano dall'elenco musicale](docs/images/music-listen.jpg)

> Ascolto del punto in cui viene tagliato il brano 2: il pulsante Ferma e la barra di avanzamento con forma d'onda (linea bianca = posizione 4:02, linea arancione = 4:09 dove la fine del video lo taglia, scurito dopo quel punto)

### 3. Colore — correzione automatica analizzata per clip

![Confronto degli stili colore](docs/images/color-compare.jpg)

> Una scena di guida con cielo azzurro confrontata tra l'originale e i 6 stili, renderizzata con gli stessi filtri della codifica. "Suggerito" ha scelto Giornata limpida per questo file. Dato che la modalità di output è "Uno per clip", puoi scegliere a cosa applicarlo (solo questo file / tutto)

- Quando aggiungi un file, Dadumi misura la gamma di luminosità, la luminosità media e la saturazione in diversi punti e crea una **correzione fissa** (contrasto, luminosità, saturazione) per quel file. Non sfarfalla da una scena all'altra e ha dei limiti contro la correzione eccessiva. **Un clip composto usa un'unica correzione che pesa le misurazioni dei suoi file in base a quanto a lungo viene usato ciascuno.**
- **6 stili**: Suggerito (automatico) · Naturale · Standard · Vivace · Giornata limpida · Notte. "Suggerito" sceglie Notte per i clip scuri (non alza la luminosità, così il rumore resta basso), Giornata limpida quando il cielo azzurro è ben visibile nella parte alta dell'inquadratura, e Standard per il resto.
- **Giornata limpida**: aumenta la saturazione dei blu e degli azzurri e scurisce leggermente, rendendo il cielo profondo e intenso e gli altri colori un po' più vivaci. Elabora solo i piani di crominanza, quindi è veloce quasi quanto Standard.
- **Finestra Confronta stili colore**: renderizza il fotogramma corrente in ogni stile con gli stessi filtri del codificatore e li mostra affiancati. Con "Uno per clip" scegli a cosa applicarlo: solo questo file (composto) / i clip dei segmenti selezionati / tutto. Con "Unisci in uno" si applica a tutto (l'impostazione del progetto).
- **Stili per clip**: quando la modalità di output è "Uno per clip", puoi impostare uno stile per ogni clip (file o composto) nell'elenco a sinistra oppure usare quello suggerito. Con "Unisci in uno" si usa un solo stile, perché l'aspetto del risultato non risulti misto, e per singolo clip puoi scegliere solo "Nessuna correzione" (gli stili impostati in precedenza per clip sono mostrati nell'elenco e si possono rimuovere).
- Sono supportati anche l'intensità (0–100%), "Anteprima correzione" nel lettore e le LUT 3D esterne (`.cube`).

### 4. Codifica — accelerazione hardware e qualità automatica

![Coda di codifica](docs/images/queue.jpg)

> Tre operazioni aggiunte con "Uno per clip": ogni operazione mostra da dove proviene (progetto · Uno per clip n/3 · clip), l'avanzamento, il tempo rimanente, la dimensione stimata, se è divisa per la codifica in parallelo e il risultato della qualità automatica (VMAF 93.9, obiettivo raggiunto)

- **Per impostazione predefinita l'output ha la stessa risoluzione e la stessa frequenza fotogrammi dell'originale** (le frequenze frazionarie come 60000/1001 restano invariate). Se serve puoi passare a 4K, 1080p, 720p o a un'altra frequenza fotogrammi.
- **Qualità automatica (predefinita)**: usa il codificatore hardware HEVC (10-bit) di Apple Silicon. Quando un'operazione inizia, Dadumi esegue codifiche di prova su alcune parti del video e trova le impostazioni che raggiungono la qualità obiettivo usando il **punteggio di qualità VMAF**. Livelli di qualità: Bilanciata (VMAF 93, limite medio 60 Mbps) / Alta qualità (VMAF 96, limite 90 Mbps).
- Altre modalità: **Bitrate fisso** (H.265/H.264, hardware/software) e **Software a 2 passaggi (x265)**.
- **Coda di codifica**: accumula più operazioni e vengono elaborate una dopo l'altra **quando premi "Avvia codifica"** (aggiungere un'operazione non la avvia, e la coda si ferma di nuovo quando tutto è finito). Quando ci sono operazioni in attesa di partire, la scheda mostra "N in attesa". Avanzamento, tempo rimanente, dimensione stimata del file, pausa, annullamento, notifica al termine, Mostra nel Finder. La coda viene ripristinata quando riapri l'app.
- **Accelerazione hardware**: anche la decodifica dell'originale avviene in hardware (VideoToolbox), e il codificatore hardware lavora nella modalità che privilegia la velocità (misurato su M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Niente ridimensionamento inutile**: quando si aggiunge un file, ne vengono letti la gamma colore (limitata/completa), le proporzioni dei pixel e la rotazione. Se un clip ha già la dimensione dell'output ed è confermato a gamma limitata, con pixel quadrati e non ruotato, viene codificato senza scale/pad. Se un valore non è noto (compresi i file di progetto più vecchi), viene eseguita la catena completa come prima. L'immagine è la stessa (tutti i 300 fotogrammi identici su un output 10-bit a gamma limitata); gli originali della fotocamera sono a gamma completa, quindi a loro non si applica.
- **Continua a codificare mentre sei via**: durante la codifica il Mac non va in stop (lo schermo può spegnersi), e la coda passa all'operazione successiva anche con lo schermo spento.
- **Scelta automatica della velocità**: durante la verifica del sistema, Dadumi misura il rendimento del decodificatore e del codificatore hardware di questo Mac (circa 20 s) e lo salva come profilo del dispositivo. Quando aggiungi un'operazione, il profilo e una breve analisi dell'originale (circa 2 s) decidono in quante parti (1–3) dividere la timeline per la codifica in parallelo, e la velocità reale delle operazioni completate viene ricordata per la volta successiva. Per le operazioni di 5 minuti o più, Dadumi misura la velocità della codifica divisa sull'originale effettivo invece di stimarla (circa 8 s). I metodi con la stessa qualità vengono usati in automatico quando sono più veloci di almeno il 15%; i metodi che cambiano il risultato (qualità automatica → bitrate fisso) vengono proposti in una finestra di scelta quando sono nettamente più veloci.
- **Regola nome file**: `{name}`, `{project}`, `{file}`, `{date}` (data di registrazione ricavata da un nome file come `VID_20261004_…`), `{today}`. Se il nome è già usato, viene aggiunto `_2`, `_3`….
- Dadumi esamina il chip, i core, la memoria e i codificatori disponibili di questo Mac e applica in automatico le **impostazioni consigliate**.

![Finestra di scelta della velocità](docs/images/speed-plan.jpg)

> Quando aggiungi alla coda, il tempo stimato di ogni metodo viene mostrato in base alle misurazioni fatte su questo Mac. Il metodo più veloce con la stessa qualità è quello predefinito, e i metodi che cambiano il risultato sono segnalati

### 5. Progetti e protezioni

- **File di progetto (`.dadumi`)**: salva lo stato del montaggio, la musica e le impostazioni di output e riaprili in seguito. Elenco dei progetti recenti. I file `.minicut` del nome precedente (MiniCut) si aprono ancora.
- **Salvataggio automatico**: anche senza salvare, l'ultimo stato del montaggio viene conservato, così puoi continuare quando riapri l'app.
- **Originali mancanti**: se un file originale non c'è più perché un'unità esterna è stata scollegata o il file è stato spostato, viene segnalato e con "Ricollega…" puoi indicare la nuova posizione. Un file bloccato da macOS non viene mostrato come mancante; aprendolo, l'app indica dove consentire l'accesso.
- **Controlli sui file di progetto**: all'apertura di un file di progetto vengono controllati i percorsi degli originali (solo percorsi assoluti), le frequenze fotogrammi e le impostazioni di output, così un file di progetto ricevuto da altri non può infilare altri comandi nell'elaborazione video (ffmpeg).
- **Preset**: salva con un nome le impostazioni di output e l'elenco musicale.
- **Protezione del file di output**: durante la codifica, Dadumi scrive in un file temporaneo (`.part`) e lo rinomina con il nome finale solo se tutto va a buon fine. Anche se l'app viene chiusa forzatamente, i processi ffmpeg e i file temporanei rimasti vengono ripuliti. Se esci durante la codifica, viene chiesta una conferma.

### 6. Verifica del sistema

![Verifica del sistema](docs/images/self-check.jpg)

> La build di release (v0.1.1, LGPL ffmpeg 9.0.2). I codificatori software (x265 · x264) non sono inclusi, quindi solo quel metodo è nascosto, e le notifiche di completamento risultano dipendenti dalle impostazioni di macOS

Al primo avvio (e in qualsiasi momento da Aiuto > Verifica del sistema…), l'app prova davvero i componenti che usa: esecuzione di ffmpeg e ffprobe, codifiche di prova hardware H.265/H.264, analisi della qualità (VMAF), scrittura nella cartella di destinazione e spazio libero, e prestazioni di codifica (rendimento del decodificatore e del codificatore hardware). I metodi di codifica che non si possono usare su questo Mac vengono bloccati nelle opzioni, e le impostazioni consigliate si adeguano di conseguenza.

- **Cartella di destinazione**: se la cartella di destinazione si trova su un'unità esterna o un NAS, oppure nelle cartelle Documenti, Scrivania o Download, il controllo automatico all'avvio non la tocca, così non compare nessuna richiesta di permesso appena apri l'app. Queste cartelle vengono controllate quando ripeti la verifica o aggiungi alla coda. Se l'unità non è collegata, compare "L'unità non è collegata".
- **Notifiche di completamento**: si attivano e disattivano in Impostazioni di Sistema di macOS > Notifiche > Dadumi. L'app non può sapere se sono attive, quindi ti indica dove controllare.

### 7. Permessi di macOS

- **L'unico permesso necessario è l'accesso a file e cartelle**: le cartelle Scrivania, Documenti e Download, le schede SD e le unità esterne (volumi rimovibili) e i NAS (volumi di rete). Dadumi non usa Accesso completo al disco, Foto, fotocamera, microfono, registrazione dello schermo né i permessi per la rete locale.
- **Richieste che spiegano il perché**: quando macOS chiede l'accesso, mostra perché Dadumi ne ha bisogno (per aprire i video e la musica che aggiungi e per salvare i risultati in una cartella di destinazione che scegli tu), in 16 lingue.
- **Si risolve subito**: quando qualcosa non riesce perché l'accesso è bloccato, il banner di errore, la coda di codifica e la verifica del sistema indicano dove consentirlo e mostrano il pulsante **"Apri Impostazioni"**, che apre Impostazioni di Sistema > Privacy e sicurezza > File e cartelle.
- **Mantenuti con gli aggiornamenti**: ogni versione è firmata con lo stesso Developer ID, quindi installando una nuova versione sopra la vecchia i permessi concessi restano.

---

## Lingua

L'interfaccia è disponibile in 16 lingue: 한국어 (predefinita) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- All'inizio Dadumi segue la **lingua di macOS** (la prima lingua in Impostazioni di Sistema > Generali > Lingua e zona). Se quella lingua non è supportata, usa l'inglese.
- Per cambiarla, scegli una lingua dal **menu della lingua nella barra in alto** oppure da **Vista > Lingua (Language)** nella barra dei menu. Il cambio è immediato (menu dell'app compresi) e viene ricordato per la volta successiva. Scegli **Automatica (lingua del sistema)** per tornare a seguire la lingua di macOS.
- Le parti disegnate da macOS stesso, come i pulsanti dei pannelli Apri e Salva, seguono la lingua di macOS. Anche i motivi mostrati nelle richieste di accesso a cartelle e unità di macOS sono inclusi in tutte le 16 lingue, quindi compaiono nella lingua di macOS.
- Le note e i messaggi di errore delle operazioni che erano già in coda restano nella lingua in cui sono stati creati.
- Le traduzioni si trovano in `app/src/locales/<language>/*.json`; il coreano (`ko`) è la lingua di origine. Le traduzioni diverse dal coreano non sono ancora state riviste da madrelingua. Quando modifichi un testo, tutte le lingue devono avere le stesse chiavi; il test del catalogo in `npx vitest run` rileva chiavi e segnaposto mancanti.

---

## Abbreviazioni da tastiera

| Tasto | Azione |
|---|---|
| `Space` | Riproduci / Pausa (anche i pulsanti ⏮ ▶ ⏭ sotto l'anteprima) |
| Premere e trascinare a sinistra/destra sulla timeline | Sposta l'indicatore di riproduzione (in qualsiasi punto del righello del tempo, della traccia video o musicale). Si aggancia ai bordi, all'inizio, alla fine e ai segni I/O |
| Trascinare con `⌥` / con `⌘` | Spostamento fine a 1/10 della velocità / senza aggancio |
| Scorrere con due dita a sinistra/destra sul trackpad | Sposta di poco l'indicatore di riproduzione (con `⌥`: più fine) |
| Passare il puntatore sulla timeline | Mostra la scena (miniatura) e il tempo in quel punto |
| `←` / `→` | Sposta di un fotogramma (agli fps dell'originale; con `Shift`: 5 secondi) |
| `Home` / `End` | Vai all'inizio / alla fine |
| `B` | Dividi all'indicatore di riproduzione |
| `Delete` | Elimina i segmenti selezionati (quelli successivi scorrono avanti) |
| `I` / `O` | Inizio / fine intervallo |
| `Esc` | Deseleziona |
| `⌘Z` / `⇧⌘Z` | Annulla / Ripeti |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Nuovo progetto / Apri / Salva / Salva con nome |
| `⇧⌘I` / `⇧⌘M` | Aggiungi video / Aggiungi musica |
| `⌘E` | Aggiungi alla coda (secondo la modalità di output) |
| `⌘/` | Abbreviazioni e istruzioni |

Le abbreviazioni funzionano anche con un'altra sorgente di input attiva (per esempio il coreano), perché seguono i tasti fisici.

---

## Flusso di lavoro

1. **Aggiungi file** o trascina i file video sulla finestra → vengono uniti in ordine sulla timeline
2. Taglia le parti che non servono con `B` e premi `Delete` (oppure segna un intervallo con `I`/`O` e taglia l'intervallo)
3. Con più clip, scegli la **modalità di output** — Unisci in uno (un solo video) / Uno per clip (un video per clip)
4. **Aggiungi musica** → riempie in automatico la durata del video e viene tagliata alla fine (se vuoi, usa l'ordine casuale o scegli un brano iniziale)
5. Controlla lo stile colore — scegline uno in **Confronta stili colore…** e applicalo a tutto (con Uno per clip puoi anche impostarlo per clip)
6. **Aggiungi alla coda** (`⌘E`) → premi **Avvia codifica** nella coda di codifica, segui l'avanzamento e ricevi una notifica al termine

Formati accettati: video `mp4 mov m4v mkv avi mts m2ts`, musica `mp3 wav m4a aac flac ogg aif aiff`.

---

## Requisiti

- **Mac con Apple Silicon** (arm64)
- **macOS 13 (Ventura) o successivo** — per le build che includono l'ffmpeg LGPL per la distribuzione ([docs/runtime-deps.md](docs/runtime-deps.md)). Una build locale di sviluppo (che copia l'ffmpeg di Homebrew) funziona solo sulla versione di macOS del Mac su cui è stata compilata o successive.
- Nient'altro da installare. ffmpeg e ffprobe sono inclusi nell'app.

## Installazione e primo avvio

1. Scarica `Dadumi_<version>_aarch64.dmg` da [Releases](https://github.com/pathcosmos/dadumi/releases), aprilo e trascina Dadumi in `Applicazioni`. L'app è firmata con Developer ID e notarizzata da Apple, quindi al primo avvio viene chiesto solo una volta di confermare l'apertura di un'app scaricata da internet.
2. Al primo avvio si apre la verifica del sistema, che misura la velocità della codifica hardware per circa 20 secondi (scrive solo nella cartella temporanea).
3. **Consenti l'accesso a file e cartelle**: macOS lo chiede la prima volta che Dadumi apre la cartella Scrivania, Documenti o Download, una scheda SD o un'unità esterna (volume rimovibile), oppure un NAS (volume di rete). Fai clic su Consenti. Gli aggiornamenti mantengono questi permessi.
   - Se hai fatto clic su Non consentire, attivalo in **Impostazioni di Sistema > Privacy e sicurezza > File e cartelle > Dadumi**. Quando qualcosa non riesce perché l'accesso è bloccato, accanto all'errore compare il pulsante "Apri Impostazioni".
   - Dadumi non usa Accesso completo al disco, Foto, fotocamera, microfono né registrazione dello schermo.
   - Avvia la prima operazione da una scheda SD o da un NAS con lo schermo sbloccato; con lo schermo bloccato nessuno può rispondere alla richiesta di permesso.
4. Le **notifiche di completamento** si attivano e disattivano in Impostazioni di Sistema di macOS > Notifiche > Dadumi.
5. **Aggiornamenti**: quando esce una nuova versione, Dadumi mostra un avviso in alto al centro della finestra all'avvio. Gli aggiornamenti si installano dal menu: in **Aggiornamento > Cerca aggiornamenti…** (o **Aggiornamento > Installa Dadumi 0.x…** quando è già stata trovata una nuova versione) fai clic su **Aggiorna ora**: scarica l'aggiornamento, si sostituisce e si riavvia (il lavoro in corso e la coda restano com'erano). Non scarica né installa nulla da solo, e durante una codifica potrai aggiornare quando finisce. Le versioni 0.1.2 e precedenti non hanno questa funzione: sostituiscile una volta con il dmg.

## Compilazione

Strumenti di sviluppo: Node.js + pnpm, Rust, Python 3. Una build locale di sviluppo richiede anche `ffmpeg` di Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` copia l'ffmpeg di Homebrew e le librerie di cui ha bisogno in `src-tauri/resources` con `scripts/bundle-ffmpeg.py`, poi compila l'app (sviluppo locale, GPL). Risultato: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Firma fissa (consigliata)**: una build senza certificato riceve una firma ad hoc, quindi macOS potrebbe trattare ogni build come un'app diversa.
Se nel portachiavi hai un certificato di firma del codice, passa il suo SHA-1 (o il nome) in `APPLE_SIGNING_IDENTITY` quando compili.
L'app (`tauri build`) e l'ffmpeg e le librerie inclusi (`bundle-ffmpeg.py`) vengono firmati con lo stesso certificato, e il requisito designato dell'app
diventa "ID bundle + nome del certificato", così un'app ricompilata viene riconosciuta come la stessa app.

1. Crea un certificato (una volta): in Xcode > Settings > Accounts, accedi con il tuo Apple ID → scegli il team → Manage Certificates… → + → Apple Development. Va bene anche un Apple ID gratuito.
2. Trova lo SHA-1: è il valore di 40 caratteri sulla riga `Apple Development: <name> (<ID>)` del comando qui sotto. Se due certificati hanno lo stesso nome, usa lo SHA-1 invece del nome.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Le build di distribuzione funzionano allo stesso modo (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Un certificato Apple Development serve per lo sviluppo sul tuo Mac. Per distribuire ad altre persone servono un certificato Developer ID e la notarizzazione ([docs/distribution.md](docs/distribution.md)).
Verifica: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` deve mostrare `Authority=Apple Development: …` e un `TeamIdentifier`.

**Build di distribuzione (macOS 13 o successivo, ffmpeg LGPL)**: compila l'app e il dmg per una release su GitHub con un solo comando.

```bash
pnpm build:release
```

Cosa fa `scripts/build-release.py`:
- Scarica l'ffmpeg LGPL dalla release [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), lo verifica con il suo `.sha256` e lo aggiunge. Il file proviene dal workflow GitHub Actions "Build ffmpeg" (o da `scripts/build-ffmpeg.sh`). Per usare un file che hai già, passa `--prebuilt <tar.gz>`.
- Compila l'app e il dmg in `app/src-tauri/target/dist/release/bundle/`, separati dalle build di sviluppo. Non sovrascrive una build di sviluppo in esecuzione e, alla fine, rimette al suo posto l'ffmpeg di sviluppo (`src-tauri/resources`).
- Controlla che la firma del bundle sia integra, che ffmpeg sia LGPL e usi solo librerie di sistema, che la versione minima di macOS sia 13 e che le licenze siano incluse. Se un controllo non passa, elenca i problemi ed esce con un errore.

Senza certificato, l'intero bundle riceve una firma ad hoc (`signingIdentity: "-"` in `tauri.conf.json`). Poiché non è notarizzata, chi la scarica deve fare clic una volta su **Impostazioni di Sistema > Privacy e sicurezza > Apri comunque**.

**Firma Developer ID e notarizzazione (dopo l'iscrizione all'Apple Developer Program, consigliata)**: produce un dmg che si apre senza avvisi.

1. Certificato (una volta): Xcode > Settings > Accounts > seleziona il team > Manage Certificates… > + > **Developer ID Application**. Può crearlo solo l'Account Holder.
2. Account di notarizzazione (una volta): crea una password specifica per app su appleid.apple.com > Sign-In and Security > App-Specific Passwords, poi salvala nel portachiavi (il comando chiede la password). Il tuo Team ID si trova su developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Compila passando lo SHA-1 del certificato `Developer ID Application: …`:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

L'app e l'ffmpeg incluso vengono firmati con l'hardened runtime e una marca temporale sicura (entrambi richiesti per la notarizzazione), e il profilo di notarizzazione viene controllato prima che la build inizi. Se i controlli passano, il dmg viene firmato, inviato per la notarizzazione (di solito qualche minuto), sottoposto a staple e verificato con Gatekeeper come "Notarized Developer ID". Se Apple lo rifiuta, lo script stampa il log di Apple ed esce. Usa `--notary-profile` per un nome di profilo diverso, oppure `--no-notarize` per provare solo la firma.
Non distribuire un'app compilata con `pnpm build:app` (sviluppo locale, GPL).

**File per l'aggiornamento automatico**: con la notarizzazione, lo script crea anche `Dadumi_<versione>_aarch64.app.tar.gz`, `.sig` e `latest.json` in `release/bundle/updater/` (l'app viene notarizzata e graffata a parte, poi archiviata e firmata). Le copie installate leggono `latest.json` dall'ultima release su GitHub, quindi carica questi tre file nella release insieme al dmg. La chiave di firma degli aggiornamenti è separata dai certificati Apple: creala una volta (sotto) e inserisci il contenuto del file `.pub` in `plugins.updater.pubkey` di `tauri.conf.json`. **Se perdi la chiave, non potrai più inviare aggiornamenti alle copie installate**: fanne un backup. Percorso della chiave: `--updater-key`; password: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` o l'elemento portachiavi `dadumi-updater`; per non creare questi file: `--no-updater` ([docs/distribution.md](docs/distribution.md), sezione 10, in coreano).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

La build LGPL non contiene x264 né x265, quindi la modalità "Software a 2 passaggi" è nascosta. La modalità predefinita (qualità automatica con HEVC hardware) non cambia.

Esecuzione in modalità di sviluppo:

```bash
pnpm tauri dev
```

## Test

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

I test che codificano video reali (`src/core/e2e*.test.ts`) vengono eseguiti solo se indichi il percorso di un video di esempio in una variabile d'ambiente.

## Struttura

```
app/
  src/core/         logica principale: montaggio, disposizione della musica, correzione colore, costruzione dei comandi, coda, regolazione della qualità (con test)
  src/components/   componenti dell'interfaccia (editor della timeline, impostazioni di output, coda, confronto colori, verifica del sistema)
  src/i18n/         configurazione di i18next, scelta della lingua e test del catalogo
  src/locales/      testi dell'interfaccia per lingua (ko = origine; native.json è usato dal lato Rust)
  src-tauri/        backend Rust (esecuzione di ffmpeg e avanzamento, file, menu, gestione della chiusura)
  scripts/          script per includere ffmpeg nel bundle
docs/               piani di progettazione e miglioramento, controlli per distribuzione e pubblicazione, dipendenze di runtime (in coreano)
```

Realizzata con [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite e [i18next](https://www.i18next.com); elaborazione video con [FFmpeg](https://ffmpeg.org).

## Documenti (in coreano)

- [docs/agents.en.md](docs/agents.en.md) (in inglese) — usare Dadumi dagli agenti IA (Claude, Codex, …): collegare il server MCP, passare i file con `open`, il formato del file di progetto (.dadumi) e il suo [schema JSON](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — continuare lo sviluppo su un altro Mac: strumenti, compilazione, test, modalità di misurazione e di test
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — misurazioni e risultati delle prestazioni di codifica, testo degli obiettivi per il lavoro successivo (sezione 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — piano di miglioramento e risultati
- [docs/distribution.md](docs/distribution.md) — release su GitHub e distribuzione sull'App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — componenti necessari in esecuzione e come viene fornito ffmpeg
- [docs/publish-check.md](docs/publish-check.md) — controlli prima della pubblicazione, ricerca su nome e marchio

## Modifiche

Funzioni visibili agli utenti, per data (le più recenti prima). La cronologia completa è nel [README in coreano](README.md#변경-이력).

### 2026-11-30
- **Guida ai permessi alla prima installazione**: quando macOS chiede l'accesso a una cartella o a un'unità, ora mostra il perché, in 16 lingue (Info.plist e `InfoPlist.strings`). Quando l'accesso è bloccato, gli errori, la coda e la verifica del sistema indicano dove consentirlo e mostrano il pulsante "Apri Impostazioni". Il controllo automatico all'avvio non tocca più una cartella di destinazione su un'unità esterna, un NAS o nella cartella Documenti, quindi all'avvio non compare nessuna richiesta. Gli originali bloccati da macOS non vengono più mostrati come "originale mancante", una cartella di destinazione su un'unità scollegata ora indica "L'unità non è collegata" invece di "permesso negato", e la riga delle notifiche nella verifica del sistema, che diceva sempre "Consentite", ora rimanda a Impostazioni di Sistema.
- **Build di release**: `pnpm build:release` compila con l'ffmpeg LGPL, controlla firma, licenze e versione minima di macOS, ed esegue la notarizzazione se riceve un certificato Developer ID. Prima release: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Controlli sui file di progetto**: l'espressione della frequenza fotogrammi, le impostazioni e i percorsi degli originali nei file di progetto vengono controllati, così un file costruito ad arte non può aggiungere filtri a ffmpeg.
- **Ascolto dei brani dall'elenco musicale** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): un pulsante ▶/■ su ogni brano riproduce solo quel brano, uno alla volta.
  - Sotto il brano in riproduzione, una barra di avanzamento con forma d'onda e il tempo; fai clic sulla barra per saltare.
  - Il brano tagliato alla fine del video ha "Ascolta il taglio", che riproduce i 10 secondi prima del taglio con la stessa dissolvenza in uscita della codifica e si ferma al taglio, segnato da una linea arancione sulla barra.
  - Riproduce al volume uniformato quando "Uniforma il volume di ogni brano" è attivo (tutti i brani abbassati della stessa proporzione se uno supererebbe il 100%), e l'elenco e l'anteprima principale si fermano a vicenda, così non suonano mai insieme.
  - Nuovi testi in tutte le 16 lingue.
- **Filmstrip** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): i segmenti sulla traccia video mostrano immagini delle scene, e passando il puntatore o trascinando sulla timeline si vedono la scena e il tempo in quel punto.
  - Un unico passaggio di ffmpeg legge solo i fotogrammi chiave (decodifica hardware, bassa priorità) e scrive un'immagine ogni 2 secondi, in cache per file (percorso, dimensione, data di modifica). I set non usati da 60 giorni e tutto ciò che supera 1 GB vengono rimossi all'avvio.
  - Mentre le immagini vengono create, quelle già pronte compaiono ogni 1.5 secondi. Un originale di 30 minuti su scheda SD richiede oltre 20 minuti per essere completato, e prima non si vedeva nulla finché non era finito.
  - **Prima le parti usate**: le immagini venivano ancora create dall'inizio del file, quindi se la timeline usava una parte avanzata (per esempio il minuto 24), le sue immagini arrivavano dopo oltre 20 minuti e fino ad allora il segmento restava un vuoto scuro. Ora le parti usate (5 secondi attorno a ogni segmento) ricevono prima circa 40 immagini per file saltando direttamente a quei punti (circa 0.6 s ciascuna), e il riempimento in ordine parte dopo che tutti i file hanno completato questa fase. Con tre originali 4K di 30 minuti su una scheda SD, le parti usate si sono riempite in 15–25 secondi per file, tutti e tre entro un minuto (prima: oltre 25 minuti per file). Su una scheda SD le due fasi che leggono lo stesso originale insieme si rallentano a vicenda, quindi vengono eseguite una dopo l'altra.
  - I punti ancora senza immagine mantengono la barra nel colore del clip invece di un vuoto scuro.
  - Chiudendo l'app si ferma anche l'ffmpeg che crea le immagini.
- **Niente ridimensionamento inutile** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): un clip che corrisponde già all'output (dimensione, gamma limitata, pixel quadrati, nessuna rotazione) viene codificato senza scale/pad. Se un valore non è noto si mantiene la catena completa; i valori vengono salvati nei file di progetto (e riletti quando un file viene ricollegato). Le codifiche di prova del controllo qualità usano lo stesso filtro.
- **Lingua al primo avvio** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): la prima schermata e la verifica del sistema non compaiono più per un attimo in coreano; senza una scelta salvata, l'app parte nella lingua di macOS (inglese se non è supportata).
- **Firma fissa per le build di sviluppo**: con `APPLE_SIGNING_IDENTITY` impostata, l'ffmpeg, l'ffprobe e le librerie inclusi vengono firmati con lo stesso certificato dell'app, così macOS considera una nuova build come la stessa app (vedi [Compilazione](#compilazione)).
- **Nessun residuo nelle cartelle di destinazione su NAS**: il controllo di scrittura della cartella di destinazione non lascia più file `._.dadumi-check-…` sui volumi SMB.

### 2026-11-29
- **Trascinamento dell'indicatore di riproduzione**: negli spostamenti ampi viene mostrato prima il fotogramma chiave più vicino, così anche gli originali 4K seguono subito, e quando ti fermi o rilasci si posiziona sul fotogramma esatto. Si aggancia ai bordi, all'inizio, alla fine e ai segni I/O (`⌘`: disattivato), `⌥` dà uno spostamento fine a 1/10 della velocità, e uno scorrimento sul trackpad lo sposta di poco. Ogni pressione dei tasti freccia sposta di un fotogramma agli fps dell'originale.
- **Musica nell'anteprima**: con la musica aggiunta, la riproduzione suona la musica impostata al posto dell'audio originale (o mixata con esso, se mantenuto), negli stessi punti, con gli stessi livelli e le stesse dissolvenze della codifica.
- **Lingue**: l'interfaccia è disponibile in 16 lingue, segue la lingua di macOS per impostazione predefinita e si può cambiare nella barra in alto o da Vista > Lingua (Language).
- **Modalità di output**: ogni progetto sceglie "Unisci in uno / Uno per clip", e "Aggiungi alla coda" segue questa scelta.
- **Stili colore**: gli stili per clip si scelgono solo con "Uno per clip". Unisci in uno usa un solo stile, con solo "Nessuna correzione" per clip.
- **Origine delle operazioni in coda**: ogni operazione mostra da quale progetto e modalità proviene e, con Uno per clip, di quale clip si tratta.
- **Musica in ordine casuale**: i brani vengono mescolati in modo che lo stesso brano non venga mai riprodotto due volte di fila; "Rimescola" crea un nuovo ordine. Con Uno per clip, ogni video riceve un ordine diverso.
- **Brano iniziale**: scegli il brano che parte all'inizio del video, in ordine dell'elenco o casuale.
- **Scelta della velocità per le operazioni lunghe**: le operazioni di 5 minuti o più misurano la velocità della codifica divisa sull'originale effettivo (stima entro ±5% per un'operazione di 30 minuti su un Mac mini M6).
- **Avanzamento di Aggiungi alla coda**: dopo "Aggiungi alla coda" (⌘E) l'app mostra ogni fase fino all'inserimento in coda (test di velocità, controlli di decodifica/lettura/scrittura, attesa del benchmark del dispositivo) con tempo trascorso, avanzamento e tempo rimanente, poi conferma "✓ Aggiunto alla coda". Durante l'aggiunta il pulsante è bloccato, e "Annulla" interrompe subito una misurazione.
- **Barra inferiore della scheda Coda di codifica**: mostra "▶ Avvia codifica / ⏸ Pausa" e "Rimuovi terminate" invece di "Aggiungi alla coda". Annullamento e rimozione delle singole operazioni restano nell'elenco.

## Licenza e note

- Il codice di Dadumi è distribuito con [licenza MIT](LICENSE).
- L'FFmpeg incluso nell'app viene eseguito come programma separato. Le build di distribuzione usano ffmpeg **LGPL** e includono il testo della licenza e le informazioni di build (`Contents/Resources/licenses/`). L'ffmpeg di Homebrew nelle build locali di sviluppo è **GPLv3** con x264 e x265, quindi non viene usato per la distribuzione.
- Dadumi non è affiliata a Blackmagic Design né a DaVinci Resolve.

## Nome

"Dadumi" (다듬이) è un attrezzo tradizionale coreano per battere i tessuti e renderli lisci, e la parola deriva da "다듬다" (rifinire, levigare). L'app prende il nome da ciò che fa: tagliare e unire video registrati e rifinirli in uno solo. Il suo nome provvisorio durante lo sviluppo iniziale era MiniCut (cambiato perché esistono già app e progetti con quel nome; vedi [docs/publish-check.md](docs/publish-check.md), sezione 6).
