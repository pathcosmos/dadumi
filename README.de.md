<p align="center"><img src="docs/images/logo.png" width="128" alt="Dadumi-Symbol"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · **Deutsch** · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — ein schlanker Videoeditor für macOS zum Schneiden, Verfeinern und Fertigstellen · by pathcosmos

**Mehrere Videos aneinanderfügen, Überflüssiges herausschneiden, Musik statt des Originaltons darunterlegen, Farben automatisch angleichen und codieren — alles in einem Fenster, in einem schlanken Videoeditor für macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=Download&style=for-the-badge" alt="Neueste Version laden"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Neueste Version laden (.dmg)</a></b><br>Mac mit Apple Silicon · macOS 13 oder neuer · mit Developer ID signiert und von Apple notariell beglaubigt · kostenlos (MIT)</p>

Lade auf der Release-Seite unter **Assets** die Datei `Dadumi_<version>_aarch64.dmg` herunter. ffmpeg ist in der App enthalten, du musst also nichts weiter installieren. Zur Installation und zu den Berechtigungen, die beim ersten Start abgefragt werden, siehe [Installation und erster Start](#installation-und-erster-start).

Dadumi entstand für die wiederkehrende Aufgabe, aus „vielen aufgenommenen Dateien → ein fertiges Video zum Hochladen“ zu machen, etwa bei Reise- oder Fahrtaufnahmen. Die Schritte, die man in einem schweren Editor jedes Mal wiederholt — zusammengesetzten Clip erstellen, schneiden, Tonspur mit Stimmen löschen, Musik aneinanderhängen und an die Videolänge anpassen, automatische Farbkorrektur, zur Render-Warteschlange hinzufügen —, schrumpfen auf ein paar Klicks.

![Hauptfenster von Dadumi](docs/images/main.jpg)

> Links: Ausgabemodus, Clipliste (inklusive zusammengesetzter Clips) und Musikliste · Mitte: farbkorrigierte Vorschau und eine einzige Timeline (Video- und Musikspur) · Rechts: Ausgabeeinstellungen und Codierwarteschlange
>
> Die Bildschirmfotos zeigen die koreanische Oberfläche. Die App kann in 16 Sprachen angezeigt werden — siehe [Sprache](#sprache).
>
> Diese README wurde aus der koreanischen und der englischen Fassung übersetzt und noch nicht von Muttersprachlern geprüft.

---

## Auf einen Blick

| Wie du es bisher gemacht hast (in einem typischen Editor) | In Dadumi |
|---|---|
| Dateien in die Timeline legen und zu einem zusammengesetzten Clip gruppieren | Dateien hineinziehen, und sie werden der Reihe nach verbunden; „Alles zusammensetzen“ macht daraus einen Clip |
| Mit der Klinge schneiden, löschen, dann die Lücke schließen | Mit `B` schneiden und `Delete` drücken — das folgende Segment rückt automatisch auf |
| Erneut zu einem zusammengesetzten Clip gruppieren | „Zusammensetzen“ erneut ausführen, und geteilte Segmente werden verbunden |
| Die Original-Tonspur mit Stimmen löschen | Standardmäßig wird der Originalton entfernt und nur Musik verwendet. Du kannst den Originalton auch behalten und mit der Musik mischen (mit Lautstärkeregelung) |
| Titel aneinanderhängen und auf die Videolänge kürzen | Die Musik füllt das Video in Listenreihenfolge oder zufällig (bei Bedarf wiederholt) und wird am Videoende abgeschnitten; Starttitel wählbar; Ein- und Ausblenden |
| Auf die Farbkorrektur-Taste „Auto“ klicken | Eine feste Korrektur pro Clip (Datei oder zusammengesetzter Clip), 6 Stile |
| Jede Datei einzeln exportieren | Ausgabemodus „Einzeln pro Clip“ — ein Video pro Clip mit derselben Musik und denselben Einstellungen |
| Zur Render-Warteschlange hinzufügen und codieren | Zur Warteschlange hinzufügen → Hardware-Codierung, Qualität automatisch für jedes Video abgestimmt |

---

## Funktionen

### 1. Bearbeiten — eine einzige Timeline

- Hinzugefügte Videodateien werden der Reihe nach zu einer Timeline verbunden. Die Reihenfolge der Clips änderst du mit ↑ ↓ in der Liste.
- **Klinge (`B`)**: teilt das Segment an der Abspielposition.
- **Löschen mit Aufrücken (`Delete`)**: Beim Löschen des ausgewählten Segments rücken die folgenden Segmente nach vorn, sodass sie direkt danach abgespielt werden.
- **Bereich ausschneiden (`I` / `O`)**: Anfang und Ende markieren und genau diesen Bereich in einem Schritt löschen.
- **Segmente trimmen**: Zieh an einem Ende eines Segments, um seine Länge zu ändern.
- **Filmstreifen**: Jedes Segment auf der Videospur zeigt kleine Bilder seiner Szenen (der schmale Streifen oben behält die Farbe der Datei). Fahre mit dem Zeiger über die Timeline, um direkt darüber die Szene und die Zeit an dieser Stelle zu sehen; das erscheint auch beim Ziehen, sodass du weißt, wo du bist, bevor die 4K-Quelle nachkommt. Die Bilder werden beim Hinzufügen einer Datei im Hintergrund in zwei Schritten erstellt. Zuerst erhalten die **von der Timeline genutzten Teile** (plus 5 Sekunden um jedes Segment) etwa 40 Bilder pro Datei, indem direkt zu diesen Zeitpunkten gesprungen wird (15–25 Sekunden pro Datei, selbst bei einer 30-minütigen 4K-Quelle auf einer SD-Karte). Wenn das für alle Dateien erledigt ist, wird jede Datei vollständig der Reihe nach gelesen, mit einem Bild alle 2 Sekunden (nur Keyframes werden gelesen: etwa 1 Sekunde pro Minute 4K auf der internen SSD, über 20 Minuten für eine 30-minütige Quelle auf einer SD-Karte). Bilder erscheinen, sobald sie fertig sind, und Stellen ohne Bild behalten den einfachen Balken in der Clipfarbe. Ziehst du ein Segment in einen Teil ohne Bilder, wird dieser Teil wieder zuerst erstellt. Fertige Bilder werden im Cache-Ordner der App (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) aufbewahrt und beim nächsten Mal sofort angezeigt. Bilder, die 60 Tage nicht genutzt wurden, und alles über 1 GB werden beim Start der App entfernt.
- **Zusammengesetzter Clip**: fasst die gewählten Segmente (auch über mehrere Dateien hinweg) oder die ganze Timeline zu einem Clip zusammen. Er erscheint als eine Zeile in der Liste links und wird als Einheit verschoben, entfernt und farbkorrigiert. Teilen und Löschen sind darin weiterhin möglich, und erneutes „Zusammensetzen“ verbindet geteilte Segmente. Es ist eine endgültige Zusammenführung für die Codierung, daher **lässt er sich nicht wieder auflösen** (nur ein gerade erstellter zusammengesetzter Clip kann widerrufen werden); Dadumi erklärt vorher, was sich ändert, und bittet um Bestätigung.
- **Ausgabemodus**: Bei zwei oder mehr Clips wählst du über der Liste links zwischen **Zu einem verbinden** (die ganze Timeline als ein Video) und **Einzeln pro Clip** (ein Video pro Clip mit derselben Musik und denselben Einstellungen). Die Wahl wird in der Projektdatei gespeichert, und „Zur Warteschlange hinzufügen“ erstellt die Aufträge entsprechend. Jeder Auftrag in der Warteschlange zeigt, aus welchem Projekt er stammt und wie (bei Einzeln pro Clip, um welchen Clip es sich handelt).
- Klicke auf ein Segment, um es auszuwählen, `Shift`/`⌘`-Klick wählt mehrere aus, Rechtsklick öffnet ein Menü.
- Widerrufen / Wiederholen (`⌘Z` / `⇧⌘Z`).

![Filmstreifen der Timeline und Positionsvorschau](docs/images/timeline-preview.jpg)

> Jedes Segment auf der Videospur zeigt einen Filmstreifen der Szenen an dieser Stelle (oben der Farbstreifen der Datei, der ausgewählte zusammengesetzte Clip weiß umrandet), darunter die Musikspur mit ihrer Wellenform. Szene und Zeit (0:55.21) unter dem Mauszeiger erscheinen direkt über der Timeline

### 2. Musik — Originalton ersetzen oder mischen, passend zur Länge

![Musikbereich und Timeline](docs/images/music.jpg)

> Zufällige Wiedergabe mit einem Starttitel (Titel 1), die tatsächliche Abspielreihenfolge (1 → 2), Lautheitsangleichung pro Titel (LUFS), der Hinweis, dass Titel 2 bei 4:09 abgeschnitten und Titel 3 nicht verwendet wird, und die Musikspur mit Wellenformen in der Timeline

- Standardmäßig wird der Originalton des Videos entfernt und nur Musik hinzugefügt. Aktiviere **Originalton des Videos behalten**, um den Originalton zu behalten und mit der Musik zu mischen; die Lautstärke von beidem lässt sich zwischen 0–200 % einstellen (Doppelklick auf einen Regler setzt 100 %). Du kannst auch nur den Originalton ohne Musik behalten. Stellen aus Quelldateien ohne Ton werden mit Stille gefüllt.
- Titel werden in Listenreihenfolge aneinandergehängt, und ist die Musik kürzer als das Video, **wird sie ab dem ersten Titel wiederholt, bis es gefüllt ist** (abschaltbar).
- **Zufällig**: Bei zwei oder mehr Titeln wählst du „Listenreihenfolge / Zufällig“. Zufällig mischt alle Titel einmal pro Durchgang, sodass jeder andere Titel einmal läuft, bevor ein Titel wiederkommt, und derselbe Titel nie zweimal hintereinander läuft (bei nur einem Titel wird dieser wiederholt). Die gemischte Reihenfolge wird im Projekt gespeichert, sodass Timeline, Informationen und codiertes Ergebnis übereinstimmen, und der Musikbereich zeigt die tatsächliche Abspielreihenfolge. „Neu mischen“ erzeugt eine neue Reihenfolge. Im Ausgabemodus „Einzeln pro Clip“ bekommt jedes Video eine andere Reihenfolge. Das Kürzen auf die Videolänge funktioniert genauso wie bei der Listenreihenfolge.
- **Starttitel**: Die Taste „Start“ an jedem Titel legt fest, welcher Titel ganz am Anfang läuft. Ob in Listenreihenfolge oder zufällig, das Video beginnt mit diesem Titel, und der Rest des ersten Durchgangs wird mit den anderen Titeln gefüllt (der Starttitel kommt nicht sofort wieder). Ab dem nächsten Durchgang wird der Starttitel wie jeder andere wiederholt.
- Die Musik wird am Videoende abgeschnitten. Der Anfang wird **eingeblendet** und das Ende **ausgeblendet**, jeweils mit eigener Länge in Sekunden (Standard: Einblenden 0 s · Ausblenden 3 s). Blendbereiche werden auf der Musikspur der Timeline dunkler dargestellt.
- Aktiviere **Lautheit der Titel angleichen**, um die Lautheit jedes Titels zu messen und alle auf -16 LUFS zu bringen. Die Liste zeigt, um wie viel jeder Titel angehoben oder abgesenkt wird, und laute Spitzen in angehobenen Titeln werden begrenzt, damit sie nicht übersteuern (bis zu +15 dB).
- Ist die Musik länger als das Video, zeigt der Musikbereich, **welcher Titel zu welcher Zeit abgeschnitten wird** und welche Titel nicht verwendet werden (jeder Titel ist mit „Abgeschnitten bei …“ oder „Nicht verwendet“ markiert). Ist sie kürzer, zeigt er, wie viele Durchgänge sie wiederholt wird oder, bei ausgeschalteter Wiederholung, wie viele Sekunden Stille am Ende bleiben.
- Die Musikspur unter der Timeline zeigt, wie weit jeder Titel reicht, und seine **Wellenform (Lautheit)**. Ein Titel, der abgeschnitten wird, hat an seinem rechten Ende eine orangefarbene Linie. Wellenformen brauchen beim ersten Mal ein paar Sekunden und werden dann gespeichert.
- Wenn du Musik hinzufügst, **spielt die Vorschau sie mit ab**: Die auf der Musikspur der Timeline liegenden Titel laufen an ihren Positionen, mit denselben Blenden, derselben Musiklautstärke und derselben Lautheitsangleichung pro Titel wie bei der Codierung. Ist der Originalton entfernt, hörst du nur die Musik; wird er behalten, hörst du beides gemischt. Ohne Musik hörst du den Originalton. (Einstellungen über 100 % werden in der Vorschau gemeinsam herunterskaliert, damit das Verhältnis gleich bleibt; die Spitzenbegrenzung gibt es nur im codierten Ergebnis.)
- **Titel in der Musikliste anhören**: Die Taste ▶ an jedem Titel spielt nur diesen Titel von Anfang an. Es läuft immer nur ein Titel (ein Klick auf einen anderen stoppt den ersten), und ein weiterer Klick (■) stoppt ihn. Bei Titeln, deren Datei fehlt, ist die Taste deaktiviert.
  - **Fortschrittsbalken**: Unter dem laufenden Titel siehst du seine ganze Wellenform, den bereits gespielten Teil und die Zeit (`0:14 / 2:30`). Klicke auf den Balken, um dorthin zu springen.
  - **Schnitt anhören**: Der Titel, der am Videoende abgeschnitten wird, hat eine Taste „Schnitt bei 0:30 anhören“. Sie spielt ab 10 Sekunden vor dem Schnitt (oder ab Beginn des Ausblendens, falls das länger ist), blendet genauso aus wie bei der Codierung und stoppt am Schnitt. Der Balken markiert den Schnitt mit einer orangefarbenen Linie und dunkelt alles danach ab. So prüfst du sofort, dass der letzte Titel nicht unschön endet.
  - **Angeglichene Lautheit**: Ist „Lautheit der Titel angleichen“ aktiviert, läuft jeder Titel mit seinem angeglichenen Pegel. Ein Player kann nicht über 100 % gehen; muss ein Titel angehoben werden, werden daher alle Titel im gleichen Verhältnis abgesenkt, und die Unterschiede zwischen den Titeln bleiben wie bei der Codierung.
  - **Getrennt von der Vorschau**: Anhören in der Liste pausiert die Hauptvorschau, und das Abspielen der Vorschau stoppt die Liste, sodass sich beides nie überschneidet.

![Einen Titel in der Musikliste anhören](docs/images/music-listen.jpg)

> Anhören, wo Titel 2 abgeschnitten wird: die Taste „Stopp“ und der Fortschrittsbalken mit Wellenform (weiße Linie = Position 4:02, orangefarbene Linie = 4:09, wo das Videoende ihn abschneidet, danach abgedunkelt)

### 3. Farbe — automatische Korrektur, pro Clip analysiert

![Vergleich der Farbstile](docs/images/color-compare.jpg)

> Eine Fahrtszene mit blauem Himmel im Vergleich zwischen Original und den 6 Stilen, gerendert mit genau den Codierfiltern. „Empfohlen“ hat für diese Datei Klarer Tag gewählt. Da der Ausgabemodus „Einzeln pro Clip“ ist, kannst du wählen, worauf der Stil angewendet wird (nur diese Datei / alles)

- Beim Hinzufügen einer Datei misst Dadumi an mehreren Stellen Helligkeitsumfang, mittlere Helligkeit und Sättigung und erstellt eine **feste Korrektur** (Kontrast, Helligkeit, Sättigung) für diese Datei. Sie flackert nicht von Szene zu Szene und hat Grenzen gegen Überkorrektur. **Ein zusammengesetzter Clip verwendet eine Korrektur, die die Messwerte seiner Dateien danach gewichtet, wie lange jede verwendet wird.**
- **6 Stile**: Empfohlen (automatisch) · Natürlich · Standard · Lebendig · Klarer Tag · Nacht. „Empfohlen“ wählt Nacht für dunkle Clips (die Helligkeit wird nicht angehoben, was das Rauschen gering hält), Klarer Tag, wenn im oberen Bildteil deutlich blauer Himmel zu sehen ist, und Standard für den Rest.
- **Klarer Tag**: erhöht die Sättigung von Blau- und Himmelblautönen und dunkelt leicht ab, sodass der Himmel tief und satt wirkt und die übrigen Farben etwas lebendiger. Es werden nur die Farbdifferenzebenen (Chroma) bearbeitet, daher ist der Stil fast so schnell wie Standard.
- **Fenster „Farbstile vergleichen“**: rendert das aktuelle Bild in jedem Stil mit denselben Filtern wie der Encoder und zeigt sie nebeneinander. Bei „Einzeln pro Clip“ wählst du, worauf angewendet wird: nur diese Datei (dieser zusammengesetzte Clip) / die Clips der ausgewählten Segmente / alles. Bei „Zu einem verbinden“ gilt der Stil für alles (Projekteinstellung).
- **Stile pro Clip**: Im Ausgabemodus „Einzeln pro Clip“ kannst du in der Liste links für jeden Clip (Datei oder zusammengesetzter Clip) einen Stil festlegen oder den Vorschlag verwenden. Bei „Zu einem verbinden“ wird ein einziger Stil verwendet, damit der Look des Ergebnisses nicht gemischt ist, und pro Clip kannst du nur „Keine Korrektur“ wählen (früher pro Clip festgelegte Stile werden in der Liste angezeigt und können entfernt werden).
- Stärke (0–100 %), „Korrekturvorschau“ im Player und externe 3D-LUTs (`.cube`) werden ebenfalls unterstützt.

### 4. Codierung — Hardwarebeschleunigung und automatische Qualität

![Codierwarteschlange](docs/images/queue.jpg)

> Drei mit „Einzeln pro Clip“ hinzugefügte Aufträge: Jeder Auftrag zeigt seine Herkunft (Projekt · Einzeln pro Clip n/3 · Clip), Fortschritt, Restzeit, geschätzte Größe, ob er für die parallele Codierung geteilt ist, und das Ergebnis der automatischen Qualität (VMAF 93.9, Ziel erreicht)

- **Standardmäßig hat die Ausgabe dieselbe Auflösung und Bildrate wie die Quelle** (gebrochene Bildraten wie 60000/1001 bleiben unverändert). Bei Bedarf kannst du auf 4K, 1080p, 720p oder eine andere Bildrate umstellen.
- **Automatische Qualität (Standard)**: verwendet den Hardware-HEVC-Encoder (10 Bit) von Apple Silicon. Beim Start eines Auftrags codiert Dadumi einige Stellen des Videos testweise und ermittelt mithilfe des **VMAF-Qualitätswerts** Einstellungen, die die Zielqualität erreichen. Qualitätsstufen: Ausgewogen (VMAF 93, durchschnittliche Obergrenze 60 Mbps) / Hohe Qualität (VMAF 96, Obergrenze 90 Mbps).
- Weitere Modi: **Feste Bitrate** (H.265/H.264, Hardware/Software) und **Software 2-Pass (x265)**.
- **Codierwarteschlange**: Stapel mehrere Aufträge, und sie werden nacheinander abgearbeitet, **sobald du „Codierung starten“ drückst** (das Hinzufügen eines Auftrags startet ihn nicht, und die Warteschlange hält wieder an, wenn alles erledigt ist). Warten Aufträge auf den Start, zeigt der Tab „N warten“. Fortschritt, Restzeit, geschätzte Dateigröße, Pause, Abbrechen, Mitteilung bei Abschluss, Im Finder zeigen. Die Warteschlange wird beim erneuten Öffnen der App wiederhergestellt.
- **Hardwarebeschleunigung**: Auch das Decodieren der Quelle läuft in Hardware (VideoToolbox), und der Hardware-Encoder läuft in seinem geschwindigkeitsorientierten Modus (gemessen auf M4 Max, 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Unnötiges Skalieren überspringen**: Beim Hinzufügen einer Datei werden Farbbereich (limited/full), Pixel-Seitenverhältnis und Drehung gelesen. Hat ein Clip bereits die Ausgabegröße und ist sicher limited range, mit quadratischen Pixeln und nicht gedreht, wird er ohne scale/pad codiert. Ist ein Wert unbekannt (auch bei älteren Projektdateien), läuft die vollständige Kette wie bisher. Das Bild ist identisch (alle 300 Frames stimmten bei einer 10-Bit-Ausgabe mit limited range überein); Kamera-Originale sind full range, daher gilt das für sie nicht.
- **Codiert weiter, während du weg bist**: Der Mac geht während der Codierung nicht in den Ruhezustand (der Bildschirm darf sich ausschalten), und die Warteschlange geht auch bei ausgeschaltetem Bildschirm zum nächsten Auftrag über.
- **Automatische Geschwindigkeitswahl**: Bei der Systemprüfung misst Dadumi den Durchsatz des Hardware-Decoders und -Encoders dieses Macs (etwa 20 s) und speichert ihn als Geräteprofil. Beim Hinzufügen eines Auftrags bestimmen das Profil und ein kurzer Blick auf die Quelle (etwa 2 s), in wie viele Teile (1–3) die Timeline für die parallele Codierung geteilt wird, und die tatsächliche Geschwindigkeit fertiger Aufträge wird für das nächste Mal gespeichert. Bei Aufträgen ab 5 Minuten misst Dadumi die Geschwindigkeit der geteilten Codierung an der tatsächlichen Quelle, statt sie vorherzusagen (etwa 8 s). Methoden mit gleicher Qualität werden automatisch verwendet, wenn sie mindestens 15 % schneller sind; Methoden, die das Ergebnis ändern (automatische Qualität → feste Bitrate), werden in einem Auswahldialog angeboten, wenn sie deutlich schneller sind.
- **Regel für Dateinamen**: `{name}`, `{project}`, `{file}`, `{date}` (Aufnahmedatum aus einem Dateinamen wie `VID_20261004_…`), `{today}`. Ist der Name bereits vergeben, wird `_2`, `_3`… angehängt.
- Dadumi berücksichtigt Chip, Kerne, Arbeitsspeicher und verfügbare Encoder dieses Macs und wendet automatisch **empfohlene Einstellungen** an.

![Dialog zur Geschwindigkeitswahl](docs/images/speed-plan.jpg)

> Beim Hinzufügen zur Warteschlange wird die geschätzte Zeit jeder Methode anhand von Messungen auf diesem Mac angezeigt. Die schnellste Methode mit gleicher Qualität ist voreingestellt, und Methoden, die das Ergebnis ändern, sind gekennzeichnet

### 5. Projekte und Absicherungen

- **Projektdateien (`.dadumi`)**: Bearbeitungsstand, Musik und Ausgabeeinstellungen sichern und wieder öffnen. Liste der letzten Projekte. `.minicut`-Dateien aus der Zeit des früheren Namens (MiniCut) lassen sich weiterhin öffnen.
- **Automatisches Sichern**: Auch ohne Sichern bleibt der letzte Bearbeitungsstand erhalten, sodass du beim erneuten Öffnen der App weitermachen kannst.
- **Fehlende Quellen**: Ist eine Quelldatei verschwunden, weil ein externes Laufwerk getrennt oder die Datei verschoben wurde, wird sie markiert, und mit „Neu verbinden …“ gibst du ihren neuen Ort an. Eine von macOS blockierte Datei wird nicht als fehlend angezeigt; beim Öffnen erfährst du, wo du den Zugriff erlaubst.
- **Prüfung von Projektdateien**: Beim Öffnen einer Projektdatei werden Quellpfade (nur absolute Pfade), Bildraten und Ausgabeeinstellungen geprüft, damit eine Projektdatei, die du von jemand anderem bekommen hast, keine fremden Befehle in die Videoverarbeitung (ffmpeg) einschleusen kann.
- **Voreinstellungen**: Ausgabeeinstellungen und Musikliste unter einem Namen sichern.
- **Schutz der Ausgabedatei**: Während der Codierung schreibt Dadumi in eine temporäre Datei (`.part`) und benennt sie erst bei Erfolg in den endgültigen Namen um. Auch wenn die App sofort beendet wird, werden zurückgebliebene ffmpeg-Prozesse und temporäre Dateien aufgeräumt. Beenden während der Codierung erfordert eine Bestätigung.

### 6. Systemprüfung

![Systemprüfung](docs/images/self-check.jpg)

> Der Release-Build (v0.1.1, LGPL-ffmpeg 9.0.2). Die Software-Encoder (x265 · x264) sind nicht enthalten, daher ist nur diese Methode ausgeblendet, und Mitteilungen bei Abschluss werden als „folgt den macOS-Einstellungen“ angezeigt

Beim ersten Start (und jederzeit über Hilfe > Systemprüfung …) testet die App die verwendeten Komponenten tatsächlich: Ausführen von ffmpeg und ffprobe, Test-Codierungen mit Hardware-H.265/H.264, Qualitätsanalyse (VMAF), Schreiben in den Ausgabeordner und freier Speicher sowie Codierleistung (Durchsatz von Hardware-Decoder und -Encoder). Codiermethoden, die auf diesem Mac nicht nutzbar sind, werden in den Optionen gesperrt, und die empfohlenen Einstellungen werden entsprechend angepasst.

- **Ausgabeordner**: Liegt der Ausgabeordner auf einem externen Laufwerk oder NAS oder im Ordner „Dokumente“, „Schreibtisch“ oder „Downloads“, lässt die automatische Prüfung beim Start ihn unberührt, damit nicht gleich beim Start eine Berechtigungsabfrage erscheint. Solche Ordner werden geprüft, wenn du die Prüfung erneut ausführst oder etwas zur Warteschlange hinzufügst. Ist das Laufwerk nicht angeschlossen, erscheint „Das Laufwerk ist nicht verbunden“.
- **Mitteilungen bei Abschluss**: werden in den macOS-Systemeinstellungen > Mitteilungen > Dadumi ein- und ausgeschaltet. Die App kann nicht erkennen, ob sie eingeschaltet sind, und verweist daher dorthin.

### 7. macOS-Berechtigungen

- **Die einzige benötigte Berechtigung ist der Zugriff auf Dateien und Ordner**: die Ordner „Schreibtisch“, „Dokumente“ und „Downloads“, SD-Karten und externe Laufwerke (Wechselmedien) sowie NAS (Netzwerkvolumes). Dadumi verwendet keine Berechtigungen für Festplattenvollzugriff, Fotos, Kamera, Mikrofon, Bildschirmaufnahme oder lokales Netzwerk.
- **Abfragen mit Begründung**: Wenn macOS nach Zugriff fragt, wird angezeigt, warum Dadumi ihn braucht (um die hinzugefügten Videos und Musik zu öffnen und Ergebnisse in einem gewählten Ausgabeordner zu speichern), in 16 Sprachen.
- **Sofort beheben**: Scheitert etwas, weil der Zugriff blockiert wurde, zeigen das Fehlerbanner, die Codierwarteschlange und die Systemprüfung, wo du ihn erlaubst, sowie die Taste **„Einstellungen öffnen“**, die Systemeinstellungen > Datenschutz & Sicherheit > Dateien und Ordner öffnet.
- **Bleiben bei Updates erhalten**: Jede Version ist mit derselben Developer ID signiert, sodass beim Installieren einer neuen Version über die alte die erteilten Berechtigungen erhalten bleiben.

---

## Sprache

Die Oberfläche ist in 16 Sprachen verfügbar: 한국어 (Standard) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- Anfangs folgt Dadumi der **macOS-Sprache** (der ersten Sprache unter Systemeinstellungen > Allgemein > Sprache & Region). Wird diese Sprache nicht unterstützt, wird Englisch verwendet.
- Zum Wechseln wählst du eine Sprache im **Sprachmenü in der oberen Leiste** oder in der Menüleiste unter **Darstellung > Sprache (Language)**. Die Änderung greift sofort (einschließlich der App-Menüs) und wird für das nächste Mal gespeichert. Wähle **Automatisch (Systemsprache)**, um wieder der macOS-Sprache zu folgen.
- Teile, die macOS selbst zeichnet, etwa die Tasten in den Öffnen- und Sichern-Dialogen, folgen der macOS-Sprache. Die Begründungen in den Zugriffsabfragen von macOS für Ordner und Laufwerke sind ebenfalls in allen 16 Sprachen enthalten und erscheinen daher in der macOS-Sprache.
- Hinweise und Fehlermeldungen von Aufträgen, die bereits in der Warteschlange waren, bleiben in der Sprache, in der sie erstellt wurden.
- Die Übersetzungen liegen in `app/src/locales/<language>/*.json`; Koreanisch (`ko`) ist die Quelle. Die Übersetzungen außer Koreanisch wurden noch nicht von Muttersprachlern geprüft. Wenn du Texte änderst, müssen alle Sprachen dieselben Schlüssel haben; der Katalogtest in `npx vitest run` findet fehlende Schlüssel und Platzhalter.

---

## Tastaturkurzbefehle

| Taste | Aktion |
|---|---|
| `Space` | Wiedergabe / Pause (auch über die Tasten ⏮ ▶ ⏭ unter der Vorschau) |
| Auf der Timeline drücken und nach links/rechts ziehen | Abspielposition verschieben (überall auf dem Zeitlineal, der Video- oder der Musikspur). Rastet an Grenzen, Anfang, Ende und I/O-Marken ein |
| Mit `⌥` / mit `⌘` ziehen | Feinbewegung mit 1/10 Geschwindigkeit / ohne Einrasten |
| Mit zwei Fingern auf dem Trackpad nach links/rechts streichen | Abspielposition leicht verschieben (mit `⌥`: feiner) |
| Mit dem Zeiger über die Timeline fahren | Szene (Miniatur) und Zeit an dieser Stelle sehen |
| `←` / `→` | Ein Bild weiter (in der Bildrate der Quelle; mit `Shift`: 5 Sekunden) |
| `Home` / `End` | Zum Anfang / zum Ende |
| `B` | An der Abspielposition teilen |
| `Delete` | Ausgewählte Segmente löschen (Nachfolgendes rückt auf) |
| `I` / `O` | Bereichsanfang / -ende |
| `Esc` | Auswahl aufheben |
| `⌘Z` / `⇧⌘Z` | Widerrufen / Wiederholen |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Neues Projekt / Öffnen / Sichern / Sichern unter |
| `⇧⌘I` / `⇧⌘M` | Video hinzufügen / Musik hinzufügen |
| `⌘E` | Zur Warteschlange hinzufügen (nach Ausgabemodus) |
| `⌘/` | Kurzbefehle und Bedienung |

Die Kurzbefehle funktionieren auch, wenn eine koreanische (oder andere) Eingabequelle aktiv ist, da sie sich nach den physischen Tasten richten.

---

## Arbeitsablauf

1. **Dateien hinzufügen** wählen oder Videodateien ins Fenster ziehen → sie werden der Reihe nach in der Timeline verbunden
2. Unerwünschte Teile mit `B` schneiden und `Delete` drücken (oder einen Bereich mit `I`/`O` markieren und ausschneiden)
3. Bei mehreren Clips den **Ausgabemodus** wählen — Zu einem verbinden (ein Video) / Einzeln pro Clip (ein Video pro Clip)
4. **Musik hinzufügen** → sie füllt automatisch die Videolänge und wird am Ende abgeschnitten (nach Wunsch zufällig oder mit Starttitel)
5. Den Farbstil prüfen — in **Farbstile vergleichen …** einen wählen und auf alles anwenden (bei Einzeln pro Clip auch pro Clip festlegbar)
6. **Zur Warteschlange hinzufügen** (`⌘E`) → in der Codierwarteschlange **Codierung starten** drücken, den Fortschritt verfolgen, bei Abschluss eine Mitteilung erhalten

Unterstützte Formate: Video `mp4 mov m4v mkv avi mts m2ts`, Musik `mp3 wav m4a aac flac ogg aif aiff`.

---

## Voraussetzungen

- **Mac mit Apple Silicon** (arm64)
- **macOS 13 (Ventura) oder neuer** — für Builds mit dem LGPL-ffmpeg für die Verteilung ([docs/runtime-deps.md](docs/runtime-deps.md)). Ein lokaler Entwicklungs-Build (der das ffmpeg von Homebrew kopiert) läuft nur auf der macOS-Version des Macs, auf dem er gebaut wurde, oder neuer.
- Sonst nichts zu installieren. ffmpeg und ffprobe sind in der App enthalten.

## Installation und erster Start

1. Lade `Dadumi_<version>_aarch64.dmg` von [Releases](https://github.com/pathcosmos/dadumi/releases) herunter, öffne es und ziehe Dadumi in `Applications`. Die App ist mit Developer ID signiert und von Apple notariell beglaubigt, daher fragt der erste Start nur einmal nach, ob du eine aus dem Internet geladene App öffnen willst.
2. Beim ersten Start öffnet sich die Systemprüfung und misst etwa 20 Sekunden lang die Geschwindigkeit der Hardware-Codierung (sie schreibt nur in den temporären Ordner).
3. **Zugriff auf Dateien und Ordner erlauben**: macOS fragt, wenn Dadumi zum ersten Mal den Ordner „Schreibtisch“, „Dokumente“ oder „Downloads“, eine SD-Karte oder ein externes Laufwerk (Wechselmedium) oder ein NAS (Netzwerkvolume) öffnet. Klicke auf „Erlauben“. Bei Updates bleiben diese Berechtigungen erhalten.
   - Hast du auf „Nicht erlauben“ geklickt, schalte den Zugriff unter **Systemeinstellungen > Datenschutz & Sicherheit > Dateien und Ordner > Dadumi** ein. Scheitert etwas, weil der Zugriff blockiert wurde, erscheint neben dem Fehler die Taste „Einstellungen öffnen“.
   - Dadumi verwendet weder Festplattenvollzugriff noch Fotos, Kamera, Mikrofon oder Bildschirmaufnahme.
   - Starte den ersten Auftrag von einer SD-Karte oder einem NAS bei entsperrtem Bildschirm; auf einem gesperrten Bildschirm kann niemand die Berechtigungsabfrage beantworten.
4. **Mitteilungen bei Abschluss** werden in den macOS-Systemeinstellungen > Mitteilungen > Dadumi ein- und ausgeschaltet.
5. **Updates**: Wenn eine neue Version erscheint, zeigt Dadumi beim Start oben in der Mitte des Fensters einen Hinweis. Updates installieren Sie über das Menü: Klicken Sie unter **Update > Nach Updates suchen …** (oder **Update > Dadumi 0.x installieren …**, sobald eine neue Version gefunden wurde) auf **Jetzt aktualisieren** – Dadumi lädt das Update, ersetzt sich und startet neu (Ihre Bearbeitung und die Warteschlange bleiben erhalten). Dadumi lädt und installiert nichts von selbst; während des Codierens können Sie danach aktualisieren. Version 0.1.2 und älter haben diese Funktion nicht; ersetzen Sie sie einmal mit der dmg.

## Kompilieren

Entwicklungswerkzeuge: Node.js + pnpm, Rust, Python 3. Ein lokaler Entwicklungs-Build braucht außerdem `ffmpeg` von Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` kopiert mit `scripts/bundle-ffmpeg.py` das ffmpeg von Homebrew und die benötigten Bibliotheken nach `src-tauri/resources` und baut dann die App (lokale Entwicklung, GPL). Ergebnis: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Feste Signatur (empfohlen)**: Ein Build ohne Zertifikat erhält eine Ad-hoc-Signatur, sodass macOS jeden Build als andere App behandeln kann.
Enthält dein Schlüsselbund ein Codesignatur-Zertifikat, übergib beim Bauen dessen SHA-1 (oder Namen) in `APPLE_SIGNING_IDENTITY`.
Die App (`tauri build`) sowie das mitgelieferte ffmpeg und die Bibliotheken (`bundle-ffmpeg.py`) werden mit demselben Zertifikat signiert, und die Designated Requirement der App
wird zu „Bundle-ID + Zertifikatsname“, sodass eine neu gebaute App als dieselbe App erkannt wird.

1. Zertifikat erstellen (einmalig): In Xcode > Settings > Accounts mit deiner Apple-ID anmelden → Team wählen → Manage Certificates… → + → Apple Development. Eine kostenlose Apple-ID genügt.
2. SHA-1 ermitteln: der 40-stellige Wert in der Zeile `Apple Development: <name> (<ID>)` der Ausgabe des folgenden Befehls. Haben zwei Zertifikate denselben Namen, verwende den SHA-1 statt des Namens.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Builds für die Verteilung funktionieren genauso (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Ein Apple-Development-Zertifikat ist für die Entwicklung auf dem eigenen Mac gedacht. Für die Weitergabe an andere brauchst du ein Developer-ID-Zertifikat und die Notarisierung ([docs/distribution.md](docs/distribution.md)).
Prüfen: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` sollte `Authority=Apple Development: …` und einen `TeamIdentifier` anzeigen.

**Build für die Verteilung (macOS 13 oder neuer, LGPL-ffmpeg)**: baut App und dmg für ein GitHub-Release mit einem Befehl.

```bash
pnpm build:release
```

Was `scripts/build-release.py` macht:
- Lädt das LGPL-ffmpeg aus dem Release [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), prüft es mit seiner `.sha256` und fügt es hinzu. Die Datei stammt aus dem GitHub-Actions-Workflow „Build ffmpeg“ (oder aus `scripts/build-ffmpeg.sh`). Um eine bereits vorhandene Datei zu verwenden, übergib `--prebuilt <tar.gz>`.
- Baut App und dmg in `app/src-tauri/target/dist/release/bundle/`, getrennt von Entwicklungs-Builds. Ein laufender Entwicklungs-Build wird nicht überschrieben, und das Entwicklungs-ffmpeg (`src-tauri/resources`) wird danach wiederhergestellt.
- Prüft, dass die Signatur des Bundles intakt ist, dass ffmpeg unter LGPL steht und nur Systembibliotheken verwendet, dass die minimale macOS-Version 13 ist und dass die Lizenzen enthalten sind. Schlägt eine Prüfung fehl, listet es die Probleme auf und bricht mit einem Fehler ab.

Ohne Zertifikat erhält das ganze Bundle eine Ad-hoc-Signatur (`signingIdentity: "-"` in `tauri.conf.json`). Da es nicht notariell beglaubigt ist, müssen Leute, die es herunterladen, einmal auf **Systemeinstellungen > Datenschutz & Sicherheit > Dennoch öffnen** klicken.

**Signatur mit Developer ID und Notarisierung (nach Beitritt zum Apple Developer Program, empfohlen)**: erzeugt ein dmg, das sich ohne Warnungen öffnet.

1. Zertifikat (einmalig): Xcode > Settings > Accounts > Team auswählen > Manage Certificates… > + > **Developer ID Application**. Nur der Account Holder kann es erstellen.
2. Notarisierungskonto (einmalig): Erstelle unter appleid.apple.com > Sign-In and Security > App-Specific Passwords ein app-spezifisches Passwort und speichere es im Schlüsselbund (der Befehl fragt nach dem Passwort). Deine Team-ID findest du unter developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Bauen und dabei den SHA-1 des Zertifikats `Developer ID Application: …` übergeben:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

Die App und das mitgelieferte ffmpeg werden mit Hardened Runtime und sicherem Zeitstempel signiert (beides für die Notarisierung erforderlich), und das Notarisierungsprofil wird vor dem Start des Builds geprüft. Bestehen die Prüfungen, wird das dmg signiert, zur Notarisierung eingereicht (meist ein paar Minuten), angeheftet (stapled) und mit Gatekeeper auf „Notarized Developer ID“ geprüft. Lehnt Apple es ab, gibt das Skript Apples Protokoll aus und bricht ab. Mit `--notary-profile` verwendest du einen anderen Profilnamen, mit `--no-notarize` testest du nur das Signieren.
Gib keine App weiter, die mit `pnpm build:app` gebaut wurde (lokale Entwicklung, GPL).

**Dateien für automatische Updates**: Beim Beglaubigen erzeugt das Skript zusätzlich `Dadumi_<Version>_aarch64.app.tar.gz`, `.sig` und `latest.json` in `release/bundle/updater/` (die App wird separat beglaubigt und geheftet, dann gepackt und signiert). Installierte Kopien lesen `latest.json` aus dem neuesten GitHub-Release, laden Sie diese drei Dateien also zusammen mit der dmg hoch. Der Update-Signaturschlüssel ist unabhängig von Apple-Zertifikaten: Erzeugen Sie ihn einmal (unten) und tragen Sie den Inhalt der `.pub`-Datei in `plugins.updater.pubkey` in `tauri.conf.json` ein. **Geht der Schlüssel verloren, können installierte Kopien keine Updates mehr erhalten** – sichern Sie ihn. Schlüsselpfad: `--updater-key`; Passwort: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` oder der Schlüsselbundeintrag `dadumi-updater`; ohne diese Dateien: `--no-updater` ([docs/distribution.md](docs/distribution.md), Abschnitt 10, auf Koreanisch).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

Der LGPL-Build enthält weder x264 noch x265, daher ist der Modus „Software 2-Pass“ ausgeblendet. Der Standardmodus (automatische Qualität mit Hardware-HEVC) ist davon nicht betroffen.

Im Entwicklungsmodus ausführen:

```bash
pnpm tauri dev
```

## Tests

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

Tests, die echtes Video codieren (`src/core/e2e*.test.ts`), laufen nur, wenn du in einer Umgebungsvariable den Pfad zu einem Beispielvideo angibst.

## Struktur

```
app/
  src/core/         Kernlogik: Bearbeitung, Musikanordnung, Farbkorrektur, Befehlserstellung, Warteschlange, Qualitätsabstimmung (mit Tests)
  src/components/   UI-Komponenten (Timeline-Editor, Ausgabeeinstellungen, Warteschlange, Farbvergleich, Systemprüfung)
  src/i18n/         i18next-Einrichtung, Sprachauswahl und Katalogtest
  src/locales/      UI-Texte pro Sprache (ko = Quelle; native.json wird von der Rust-Seite verwendet)
  src-tauri/        Rust-Backend (Ausführen von ffmpeg und Fortschritt, Dateien, Menüs, Beenden)
  scripts/          Skripte zum Bündeln von ffmpeg
docs/               Design- und Verbesserungspläne, Prüfungen für Verteilung und Veröffentlichung, Laufzeitabhängigkeiten (auf Koreanisch)
```

Gebaut mit [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite und [i18next](https://www.i18next.com); Videoverarbeitung mit [FFmpeg](https://ffmpeg.org).

## Dokumente (auf Koreanisch)

- [docs/agents.en.md](docs/agents.en.md) (Englisch) — Dadumi aus KI-Agenten (Claude, Codex, …) heraus nutzen: den MCP-Server verbinden, Dateien mit `open` übergeben, das Format der Projektdatei (.dadumi) und sein [JSON-Schema](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — Entwicklung auf einem anderen Mac fortsetzen: Werkzeuge, Build, Tests, Mess- und Testmodi
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — Messungen und Ergebnisse zur Codierleistung, Zielbeschreibung für die nächsten Arbeiten (Abschnitt 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — Verbesserungsplan und Ergebnisse
- [docs/distribution.md](docs/distribution.md) — Verteilung über GitHub-Releases und den App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — zur Laufzeit benötigte Komponenten und wie ffmpeg bereitgestellt wird
- [docs/publish-check.md](docs/publish-check.md) — Prüfungen vor der Veröffentlichung, Recherche zu Name und Marke

## Änderungen

Für Nutzer sichtbare Funktionen nach Datum (neueste zuerst). Die vollständige Historie steht in der [koreanischen README](README.md#변경-이력).

### 2026-11-30
- **Berechtigungshinweise bei der Erstinstallation**: Wenn macOS nach Zugriff auf Ordner oder Laufwerke fragt, wird jetzt der Grund angezeigt, in 16 Sprachen (Info.plist und `InfoPlist.strings`). Ist der Zugriff blockiert, zeigen Fehlermeldungen, die Warteschlange und die Systemprüfung, wo du ihn erlaubst, sowie die Taste „Einstellungen öffnen“. Die automatische Prüfung beim Start greift nicht mehr auf einen Ausgabeordner auf einem externen Laufwerk, einem NAS oder im Ordner „Dokumente“ zu, sodass nicht gleich beim Start eine Abfrage erscheint. Von macOS blockierte Quellen werden nicht mehr als „Original fehlt“ angezeigt, ein Ausgabeordner auf einem nicht angeschlossenen Laufwerk meldet jetzt „Das Laufwerk ist nicht verbunden“ statt „Zugriff verweigert“, und die Zeile für Mitteilungen in der Systemprüfung, die immer „Erlaubt“ anzeigte, verweist jetzt auf die Systemeinstellungen.
- **Release-Builds**: `pnpm build:release` baut mit dem LGPL-ffmpeg, prüft Signatur, Lizenzen und minimale macOS-Version und lässt notariell beglaubigen, wenn ein Developer-ID-Zertifikat angegeben ist. Erstes Release: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Prüfung von Projektdateien**: Bildratenausdruck, Einstellungen und Quellpfade in Projektdateien werden geprüft, sodass eine präparierte Datei keine ffmpeg-Filter anhängen kann.
- **Titel in der Musikliste anhören** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): Eine Taste ▶/■ an jedem Titel spielt nur diesen Titel, immer nur einen gleichzeitig.
  - Unter dem laufenden Titel ein Fortschrittsbalken mit Wellenform und die Zeit; ein Klick auf den Balken springt dorthin.
  - Der am Videoende abgeschnittene Titel erhält „Schnitt anhören“: Es spielt die 10 Sekunden vor dem Schnitt mit demselben Ausblenden wie bei der Codierung und stoppt am Schnitt, der auf dem Balken mit einer orangefarbenen Linie markiert ist.
  - Wiedergabe mit angeglichener Lautheit, wenn „Lautheit der Titel angleichen“ aktiviert ist (alle Titel werden im gleichen Verhältnis abgesenkt, falls einer über 100 % käme), und Liste und Hauptvorschau stoppen sich gegenseitig, sodass sie nie gleichzeitig spielen.
  - Neue Texte in allen 16 Sprachen.
- **Filmstreifen** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): Segmente auf der Videospur zeigen Szenenbilder, und Überfahren oder Ziehen auf der Timeline zeigt Szene und Zeit an dieser Stelle.
  - Ein einziger ffmpeg-Durchlauf liest nur Keyframes (Hardware-Decodierung, niedrige Priorität) und schreibt alle 2 Sekunden ein Bild, pro Datei zwischengespeichert (Pfad, Größe, Änderungsdatum). Sätze, die 60 Tage nicht genutzt wurden, und alles über 1 GB werden beim Start entfernt.
  - Während die Bilder erstellt werden, erscheinen die bereits fertigen alle 1.5 Sekunden. Eine 30-minütige Quelle auf einer SD-Karte braucht über 20 Minuten bis zum Abschluss, und vorher war bis dahin nichts zu sehen.
  - **Genutzte Teile zuerst**: Die Bilder wurden bisher noch ab Dateianfang erstellt; nutzte die Timeline einen späten Teil (etwa Minute 24), kamen dessen Bilder erst nach über 20 Minuten, und das Segment blieb bis dahin eine dunkle Fläche. Jetzt erhalten die genutzten Teile (5 Sekunden um jedes Segment) zuerst etwa 40 Bilder pro Datei, indem direkt zu diesen Zeitpunkten gesprungen wird (etwa 0.6 s pro Bild), und das Auffüllen der Reihe nach beginnt, wenn alle Dateien das erledigt haben. Bei drei 30-minütigen 4K-Quellen auf einer SD-Karte waren die genutzten Teile in 15–25 Sekunden pro Datei gefüllt, alle drei innerhalb einer Minute (vorher: über 25 Minuten pro Datei). Lesen beide Schritte gleichzeitig dieselbe Quelle, bremsen sie sich auf einer SD-Karte gegenseitig aus, daher laufen sie nacheinander.
  - Stellen ohne Bild behalten den Balken in der Clipfarbe statt einer dunklen Fläche.
  - Beim Beenden der App wird auch das ffmpeg beendet, das die Bilder erstellt.
- **Unnötiges Skalieren überspringen** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): Ein Clip, der bereits zur Ausgabe passt (Größe, limited range, quadratische Pixel, keine Drehung), wird ohne scale/pad codiert. Bei unbekannten Werten bleibt die vollständige Kette; die Werte werden in Projektdateien gespeichert (und beim Neuverbinden einer Datei neu gelesen). Test-Codierungen der Qualitätsprüfung verwenden denselben Filter.
- **Sprache beim ersten Start** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): Der erste Bildschirm und die Systemprüfung blitzen nicht mehr kurz auf Koreanisch auf; ohne gespeicherte Wahl startet die App in der macOS-Sprache (Englisch, falls nicht unterstützt).
- **Feste Signatur für Entwicklungs-Builds**: Ist `APPLE_SIGNING_IDENTITY` gesetzt, werden das mitgelieferte ffmpeg, ffprobe und die Bibliotheken mit demselben Zertifikat wie die App signiert, sodass macOS einen neuen Build als dieselbe App erkennt (siehe [Kompilieren](#kompilieren)).
- **Keine Rückstände in NAS-Ausgabeordnern**: Die Schreibprüfung des Ausgabeordners hinterlässt auf SMB-Volumes keine `._.dadumi-check-…`-Dateien mehr.

### 2026-11-29
- **Abspielposition ziehen**: Bei großen Bewegungen wird zuerst der nächstgelegene Keyframe gezeigt, sodass selbst 4K-Quellen sofort folgen, und beim Anhalten oder Loslassen wird das exakte Bild angezeigt. Sie rastet an Grenzen, Anfang, Ende und I/O-Marken ein (`⌘`: aus), `⌥` ermöglicht Feinbewegung mit 1/10 Geschwindigkeit, und ein Streichen auf dem Trackpad verschiebt sie leicht. Ein Pfeiltastenschritt ist ein Bild in der Bildrate der Quelle.
- **Musik in der Vorschau**: Ist Musik hinzugefügt, spielt die Wiedergabe statt des Originaltons die eingestellte Musik (oder mit ihm gemischt, wenn er behalten wird), an denselben Stellen, mit denselben Pegeln und Blenden wie bei der Codierung.
- **Sprachen**: Die Oberfläche ist in 16 Sprachen verfügbar, folgt standardmäßig der macOS-Sprache und kann in der oberen Leiste oder unter Darstellung > Sprache (Language) gewechselt werden.
- **Ausgabemodus**: Jedes Projekt wählt „Zu einem verbinden / Einzeln pro Clip“, und „Zur Warteschlange hinzufügen“ richtet sich danach.
- **Farbstile**: Stile pro Clip werden nur bei „Einzeln pro Clip“ gewählt. Zu einem verbinden verwendet einen Stil, pro Clip nur mit „Keine Korrektur“.
- **Herkunft der Aufträge**: Jeder Auftrag zeigt, aus welchem Projekt und Modus er stammt, und bei Einzeln pro Clip, um welchen Clip es sich handelt.
- **Zufällige Musik**: Titel werden so gemischt, dass derselbe Titel nie zweimal hintereinander läuft; „Neu mischen“ erzeugt eine neue Reihenfolge. Bei Einzeln pro Clip bekommt jedes Video eine andere Reihenfolge.
- **Starttitel**: Wähle den Titel, der ganz am Anfang läuft, in Listenreihenfolge oder zufällig.
- **Geschwindigkeitswahl für lange Aufträge**: Aufträge ab 5 Minuten messen die Geschwindigkeit der geteilten Codierung an der tatsächlichen Quelle (Schätzung innerhalb von ±5 % bei einem 30-minütigen Auftrag auf einem Mac mini M6).
- **Fortschritt beim Hinzufügen zur Warteschlange**: Nach „Zur Warteschlange hinzufügen“ (⌘E) zeigt die App jeden Schritt, bis der Auftrag eingereiht ist (Geschwindigkeitstests, Decodier-/Lese-/Schreibprüfungen, Warten auf den Geräte-Benchmark), mit verstrichener Zeit, Fortschritt und Restzeit, und bestätigt dann „✓ Zur Warteschlange hinzugefügt“. Die Taste ist während des Hinzufügens gesperrt, und „Abbrechen“ stoppt eine Messung sofort.
- **Untere Leiste im Tab „Codierwarteschlange“**: zeigt „▶ Codierung starten / ⏸ Pausieren“ und „Fertige entfernen“ statt „Zur Warteschlange hinzufügen“. Abbrechen und Entfernen einzelner Aufträge bleiben in der Liste.

## Lizenz und Hinweise

- Der Code von Dadumi steht unter der [MIT-Lizenz](LICENSE).
- Das mit der App gelieferte FFmpeg läuft als separates Programm. Builds für die Verteilung verwenden **LGPL**-ffmpeg und enthalten den Lizenztext und die Build-Informationen (`Contents/Resources/licenses/`). Das Homebrew-ffmpeg in lokalen Entwicklungs-Builds steht unter **GPLv3** und enthält x264 und x265, daher wird es nicht für die Verteilung verwendet.
- Dadumi steht in keiner Verbindung zu Blackmagic Design oder DaVinci Resolve.

## Name

„Dadumi“ (다듬이) ist ein traditionelles koreanisches Werkzeug, mit dem Stoff glatt geklopft wird, und das Wort kommt von „다듬다“ (zurechtschneiden, verfeinern). Die App ist nach dem benannt, was sie tut: aufgenommene Videos schneiden, zusammenfügen und zu einem einzigen verfeinern. Ihr früher Entwicklungsname war MiniCut (geändert, weil es Apps und Projekte mit diesem Namen gibt; siehe [docs/publish-check.md](docs/publish-check.md), Abschnitt 6).
