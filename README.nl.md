<p align="center"><img src="docs/images/logo.png" width="128" alt="Dadumi-pictogram"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · **Nederlands** · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — een lichte video-editor voor macOS om te knippen, bij te werken en af te ronden · door pathcosmos

**Voeg meerdere video's samen, knip eruit wat je niet nodig hebt, leg muziek eronder in plaats van het originele geluid, laat de kleuren automatisch corrigeren en encodeer — alles in één scherm, in een lichte video-editor voor macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=downloaden&style=for-the-badge" alt="Download de nieuwste versie"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Download de nieuwste versie (.dmg)</a></b><br>Mac met Apple Silicon · macOS 13 of nieuwer · ondertekend met Developer ID en genotariseerd door Apple · gratis (MIT)</p>

Download op de releasepagina `Dadumi_<version>_aarch64.dmg` onder **Assets**. ffmpeg zit in de app, dus je hoeft verder niets te installeren. Voor de installatie en de toestemmingen die bij de eerste start worden gevraagd, zie [Installatie en eerste start](#installatie-en-eerste-start).

Dadumi is gemaakt voor het steeds terugkerende werk van "veel opgenomen bestanden → één video klaar om te uploaden", zoals reis- of dashcambeelden. De stappen die je in een zware editor elke keer herhaalt — een samengestelde clip maken, knippen, het spraakspoor verwijderen, muziek samenvoegen en op de lengte van de video afstemmen, automatische kleurcorrectie, toevoegen aan de renderwachtrij — worden een paar klikken.

![Hoofdvenster van Dadumi](docs/images/main.jpg)

> Links: uitvoermodus, cliplijst (inclusief samengestelde clips) en muzieklijst · Midden: voorvertoning met kleurcorrectie en één tijdlijn (video- en muziekspoor) · Rechts: uitvoerinstellingen en encodeerwachtrij
>
> De schermafbeeldingen tonen de Koreaanse interface. De app is beschikbaar in 16 talen — zie [Taal](#taal).
>
> Deze README is vertaald vanuit de Koreaanse en Engelse versie en is nog niet nagelezen door een moedertaalspreker.

---

## In één oogopslag

| Wat je vroeger deed (in een gewone editor) | In Dadumi |
|---|---|
| Bestanden op de tijdlijn zetten en tot een samengestelde clip groeperen | Sleep bestanden erin en ze worden op volgorde samengevoegd; "Alles samenstellen" maakt er één clip van |
| Knippen met het mes, verwijderen en dan het gat dichten | Knip met `B` en druk op `Delete` — het volgende fragment schuift vanzelf op |
| Opnieuw tot een samengestelde clip groeperen | Voer "Maak samengestelde clip" opnieuw uit en gesplitste fragmenten worden samengevoegd |
| Het originele spraakspoor verwijderen | Standaard wordt het originele geluid verwijderd en alleen muziek gebruikt. Je kunt het originele geluid ook behouden en met de muziek mengen (met volumeregeling) |
| Nummers samenvoegen en op de lengte van de video inkorten | Muziek vult de video in lijstvolgorde of willekeurig (herhaald indien nodig) en wordt aan het eind van de video afgekapt; kies een startnummer; fade-in en fade-out |
| Op de knop "Auto" voor kleurcorrectie klikken | Eén vaste correctie per clip (bestand of samengestelde clip), 6 stijlen |
| Elk bestand apart exporteren | Uitvoermodus "Eén per clip" — één video per clip met dezelfde muziek en instellingen |
| Aan de renderwachtrij toevoegen en encoderen | Voeg toe aan wachtrij → hardware-encodering, kwaliteit automatisch afgestemd per video |

---

## Functies

### 1. Bewerken — één tijdlijn

- Videobestanden die je toevoegt, worden op volgorde samengevoegd tot één tijdlijn. Verander de volgorde van clips met ↑ ↓ in de lijst.
- **Splitsen (`B`)**: splitst het fragment bij de afspeelkop.
- **Verwijderen en opschuiven (`Delete`)**: als je het geselecteerde fragment verwijdert, schuiven de volgende fragmenten naar voren zodat ze er direct op volgen.
- **Bereik wegknippen (`I` / `O`)**: markeer een begin en een einde en verwijder in één keer alleen dat bereik.
- **Fragmenten trimmen**: sleep een van de uiteinden van een fragment om de lengte te veranderen.
- **Filmstrip**: elk fragment op het videospoor toont kleine beelden van zijn scènes (de dunne strook bovenaan houdt de kleur van het bestand). Beweeg over de tijdlijn om de scène en tijd op die plek er net boven te zien; dat werkt ook tijdens het slepen, zodat je ziet waar je bent voordat de 4K-bron is bijgewerkt. De beelden worden bij het toevoegen van een bestand in twee stappen op de achtergrond gemaakt. Eerst krijgen de **delen die de tijdlijn gebruikt** (plus 5 seconden rond elk fragment) ongeveer 40 beelden per bestand door direct naar die tijden te springen (15–25 seconden per bestand, zelfs voor een 4K-bron van 30 minuten op een SD-kaart). Als elk bestand dat heeft gedaan, wordt het hele bestand op volgorde gelezen voor één beeld per 2 seconden (alleen keyframes worden gelezen: ongeveer 1 seconde per minuut 4K op de interne SSD, meer dan 20 minuten voor een bron van 30 minuten op een SD-kaart). Beelden verschijnen zodra ze gemaakt zijn, en plekken zonder beeld houden de effen balk in de clipkleur. Als je een fragment uitrekt tot in een deel zonder beelden, wordt dat deel weer eerst gemaakt. Voltooide beelden worden bewaard in de cachemap van de app (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`), zodat ze de volgende keer meteen verschijnen. Beelden die 60 dagen niet zijn gebruikt, en alles boven 1 GB, worden bij het starten van de app verwijderd.
- **Samengestelde clip**: groepeert de gekozen fragmenten (ook uit meerdere bestanden) of de hele tijdlijn tot één clip. Die verschijnt als één rij in de lijst links en wordt als één geheel verplaatst, verwijderd en in kleur gecorrigeerd. Splitsen en verwijderen binnen de clip werkt nog steeds, en "Maak samengestelde clip" opnieuw uitvoeren voegt gesplitste fragmenten samen. Het is een definitieve samenvoeging voor het encoderen, dus **de groepering kan niet worden opgeheven** (alleen een samengestelde clip die je net hebt gemaakt kun je ongedaan maken); Dadumi legt eerst uit wat er verandert en vraagt om bevestiging.
- **Uitvoermodus**: kies bij twee of meer clips boven de lijst links tussen **Voeg samen tot één** (de hele tijdlijn als één video) en **Eén per clip** (één video per clip met dezelfde muziek en instellingen). De keuze wordt in het projectbestand bewaard, en "Voeg toe aan wachtrij" maakt de taken op deze manier aan. Elke taak in de wachtrij toont uit welk project en op welke manier hij is gemaakt (bij Eén per clip ook welke clip het is).
- Klik op een fragment om het te selecteren, `Shift`/`⌘`-klik om er meerdere te selecteren, klik met de rechtermuisknop voor een menu.
- Herstel / Opnieuw (`⌘Z` / `⇧⌘Z`).

![Filmstrip op de tijdlijn en positievoorvertoning](docs/images/timeline-preview.jpg)

> Elk fragment op het videospoor toont een filmstrip van de scènes op die plek (kleurband van het bestand bovenaan, de geselecteerde samengestelde clip wit omrand), met daaronder het muziekspoor en de golfvorm. De scène en tijd (0:55.21) onder de muisaanwijzer verschijnen net boven de tijdlijn

### 2. Muziek — het originele geluid vervangen of mengen, op lengte gebracht

![Muziekpaneel en tijdlijn](docs/images/music.jpg)

> Willekeurig met een startnummer (nummer 1), de werkelijke afspeelvolgorde (1 → 2), gelijke luidheid per nummer (LUFS), de melding dat nummer 2 op 4:09 wordt afgekapt en nummer 3 niet wordt gebruikt, en het muziekspoor met golfvormen op de tijdlijn

- Standaard wordt het originele geluid van de video verwijderd en alleen muziek toegevoegd. Zet **Behoud origineel videogeluid** aan om het originele geluid te behouden en met de muziek te mengen; stel het volume van elk in tussen 0–200% (dubbelklik op een schuifregelaar voor 100%). Je kunt ook alleen het originele geluid behouden, zonder muziek. Delen uit bronbestanden zonder geluid worden met stilte gevuld.
- Nummers worden in lijstvolgorde samengevoegd, en als de muziek korter is dan de video, **wordt vanaf het eerste nummer herhaald om de video te vullen** (kan worden uitgezet).
- **Willekeurig**: kies bij twee of meer nummers "Lijstvolgorde / Willekeurig". Willekeurig schudt alle nummers één keer per ronde, zodat elk ander nummer één keer speelt voordat een nummer terugkomt, en hetzelfde nummer nooit twee keer achter elkaar speelt (met één nummer wordt dat nummer herhaald). De geschudde volgorde wordt in het project bewaard, zodat tijdlijn, informatie en geëncodeerd resultaat overeenkomen, en het muziekpaneel toont de werkelijke afspeelvolgorde. "Schud opnieuw" maakt een nieuwe volgorde. Met de uitvoermodus "Eén per clip" krijgt elke video een andere volgorde. Het afkappen op de lengte van de video werkt hetzelfde als bij lijstvolgorde.
- **Startnummer**: met de knop "Start" bij elk nummer kies je het nummer dat helemaal aan het begin speelt. Of het nu in lijstvolgorde of willekeurig is, de video begint met dat nummer en de rest van de eerste ronde wordt met de andere nummers gevuld (het startnummer komt niet meteen terug). Vanaf de volgende ronde wordt het startnummer herhaald zoals elk ander nummer.
- Muziek wordt afgekapt waar de video eindigt. Het begin krijgt een **fade-in** en het einde een **fade-out**, elk met een eigen lengte in seconden (standaard fade-in 0 s · fade-out 3 s). Fadebereiken worden donkerder weergegeven op het muziekspoor van de tijdlijn.
- Zet **Gelijke luidheid per nummer** aan om de luidheid van elk nummer te meten en alle nummers op -16 LUFS te brengen. De lijst toont hoeveel elk nummer harder of zachter wordt gezet, en luide pieken in hardere nummers worden begrensd zodat ze niet oversturen (tot +15 dB).
- Als de muziek langer is dan de video, vertelt het muziekpaneel **welk nummer op welke tijd wordt afgekapt** en welke nummers niet worden gebruikt (elk nummer krijgt "Afgekapt op …" of "Niet gebruikt"). Is de muziek korter, dan zie je hoeveel rondes worden herhaald, of, als herhalen uit staat, hoeveel seconden stilte er aan het eind overblijft.
- Het muziekspoor onder de tijdlijn toont hoe ver elk nummer loopt en zijn **golfvorm (luidheid)**. Een nummer dat wordt afgekapt, heeft een oranje lijn aan de rechterkant. Golfvormen duren de eerste keer een paar seconden en worden daarna bewaard.
- Als je muziek toevoegt, **speelt de voorvertoning die ook af**: de nummers op het muziekspoor van de tijdlijn spelen op hun plek, met dezelfde fades, hetzelfde muziekvolume en dezelfde gelijke luidheid per nummer als de encodering. Is het originele geluid verwijderd, dan hoor je alleen de muziek; is het behouden, dan hoor je beide gemengd. Zonder muziek hoor je het originele geluid. (Instellingen boven 100% worden in de voorvertoning samen verlaagd zodat de balans gelijk blijft; piekbegrenzing zit alleen in het geëncodeerde resultaat.)
- **Nummers beluisteren vanuit de muzieklijst**: de knop ▶ bij elk nummer speelt alleen dat nummer vanaf het begin. Er speelt maar één nummer tegelijk (een ander aanklikken stopt het eerste), en nog een keer klikken (■) stopt het. De knop is uitgeschakeld voor nummers waarvan het bestand ontbreekt.
  - **Voortgangsbalk**: onder het spelende nummer zie je de hele golfvorm, het deel dat al is afgespeeld en de tijd (`0:14 / 2:30`). Klik op de balk om daarheen te springen.
  - **Afkapping beluisteren**: het nummer dat wordt afgekapt als de video eindigt, heeft een knop "Afkapping bij 0:30 beluisteren". Die speelt vanaf 10 seconden voor de afkapping (of vanaf het begin van de fade-out als die langer is), fadet op dezelfde manier als de encodering en stopt bij de afkapping. De balk markeert de afkapping met een oranje lijn en maakt wat erna komt donkerder. Zo controleer je meteen dat het laatste nummer niet onhandig eindigt.
  - **Gelijke luidheid**: met "Gelijke luidheid per nummer" aan speelt elk nummer op zijn gelijkgetrokken niveau. Een speler kan niet boven 100% gaan, dus als een nummer harder moet, worden alle nummers met dezelfde verhouding zachter gezet en blijven de verschillen tussen nummers zoals in de encodering.
  - **Los van de voorvertoning**: luisteren in de lijst pauzeert de hoofdvoorvertoning, en de voorvertoning afspelen stopt de lijst, zodat de twee nooit overlappen.

![Een nummer beluisteren in de muzieklijst](docs/images/music-listen.jpg)

> Horen waar nummer 2 wordt afgekapt: de knop Stoppen en de voortgangsbalk met golfvorm (witte lijn = positie 4:02, oranje lijn = 4:09 waar het einde van de video het afkapt, daarna gedimd)

### 3. Kleur — automatische correctie, per clip geanalyseerd

![Vergelijking van kleurstijlen](docs/images/color-compare.jpg)

> Een rijscène met blauwe lucht, vergeleken tussen het origineel en de 6 stijlen, weergegeven met exact dezelfde filters als bij het encoderen. "Aanbevolen" koos Heldere dag voor dit bestand. Omdat de uitvoermodus "Eén per clip" is, kun je kiezen waarop het wordt toegepast (Alleen dit bestand / Alles)

- Als je een bestand toevoegt, meet Dadumi op meerdere punten het helderheidsbereik, de gemiddelde helderheid en de verzadiging en maakt een **vaste correctie** (contrast, helderheid, verzadiging) voor dat bestand. Die flikkert niet van scène tot scène en heeft grenzen tegen overcorrectie. **Een samengestelde clip gebruikt één correctie die de metingen van zijn bestanden weegt naar hoe lang elk wordt gebruikt.**
- **6 stijlen**: Aanbevolen (automatisch) · Natuurlijk · Standaard · Levendig · Heldere dag · Nacht. "Aanbevolen" kiest Nacht voor donkere clips (de helderheid wordt niet verhoogd, wat ruis beperkt), Heldere dag als er duidelijk blauwe lucht in het bovenste deel van het beeld te zien is, en Standaard voor de rest.
- **Heldere dag**: verhoogt de verzadiging van blauw en hemelsblauw en maakt het beeld iets donkerder, zodat de lucht diep en vol wordt en andere kleuren iets levendiger. Alleen de chromavlakken worden bewerkt, dus het is bijna even snel als Standaard.
- **Venster Vergelijk kleurstijlen**: geeft het huidige beeld in elke stijl weer met dezelfde filters als de encoder en toont ze naast elkaar. Met "Eén per clip" kies je waarop het wordt toegepast: Alleen dit bestand (samengestelde clip) / de clips van de Geselecteerde fragmenten / Alles. Met "Voeg samen tot één" geldt het voor alles (de projectinstelling).
- **Stijlen per clip**: als de uitvoermodus "Eén per clip" is, kun je in de lijst links voor elke clip (bestand of samengestelde clip) een stijl instellen of de aanbeveling gebruiken. Met "Voeg samen tot één" wordt één stijl gebruikt zodat het resultaat er niet gemengd uitziet, en per clip kun je alleen "Geen correctie" kiezen (eerder per clip ingestelde stijlen worden in de lijst getoond en kunnen worden gewist).
- Sterkte (0–100%), "Voorvertoning correctie" in de speler en externe 3D-LUT's (`.cube`) worden ook ondersteund.

### 4. Encoderen — hardwareversnelling en automatische kwaliteit

![Encodeerwachtrij](docs/images/queue.jpg)

> Drie taken toegevoegd met "Eén per clip": elke taak toont waar hij vandaan komt (project · Eén per clip n/3 · clip), de voortgang, de resterende tijd, de geschatte grootte, of hij voor parallel encoderen is gesplitst, en het resultaat van de automatische kwaliteit (VMAF 93.9, doel gehaald)

- **Standaard heeft de uitvoer dezelfde resolutie en framesnelheid als de bron** (gebroken waarden zoals 60000/1001 blijven zoals ze zijn). Je kunt indien nodig overschakelen naar 4K, 1080p, 720p of een andere framesnelheid.
- **Automatische kwaliteit (standaard)**: gebruikt de hardware-HEVC-encoder (10-bit) van Apple Silicon. Als een taak begint, doet Dadumi een testencodering van enkele delen van de video en zoekt met de **VMAF-kwaliteitsscore** instellingen die de doelkwaliteit halen. Kwaliteitsniveaus: Gebalanceerd (VMAF 93, gemiddelde bovengrens 60 Mbps) / Hoge kwaliteit (VMAF 96, bovengrens 90 Mbps).
- Andere modi: **Vaste bitsnelheid** (H.265/H.264, hardware/software) en **Software 2-pass (x265)**.
- **Encodeerwachtrij**: zet meerdere taken klaar en ze worden na elkaar verwerkt **zodra je op "Start encoderen" drukt** (een taak toevoegen start hem niet, en de wachtrij stopt weer als alles klaar is). Als er taken wachten om te starten, toont het tabblad "N wachten". Voortgang, resterende tijd, geschatte bestandsgrootte, pauzeren, annuleren, een melding als het klaar is, Toon in Finder. De wachtrij wordt hersteld als je de app opnieuw opent.
- **Hardwareversnelling**: ook het decoderen van de bron gebeurt in hardware (VideoToolbox), en de hardware-encoder draait in de modus met voorrang voor snelheid (gemeten op M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Onnodig schalen overslaan**: bij het toevoegen van een bestand worden het kleurbereik (limited/full), de pixelverhouding en de rotatie gelezen. Als een clip al de uitvoergrootte heeft en zeker limited range, vierkante pixels en geen rotatie heeft, wordt hij zonder scale/pad geëncodeerd. Is een waarde onbekend (ook bij oudere projectbestanden), dan draait de volledige keten zoals voorheen. Het beeld is hetzelfde (alle 300 frames kwamen overeen bij een 10-bit limited-range uitvoer); camera-originelen zijn full range, dus voor die bestanden geldt het niet.
- **Blijft encoderen als je weg bent**: de Mac gaat tijdens het encoderen niet in sluimer (het scherm kan wel uitgaan), en de wachtrij gaat ook met het scherm uit door naar de volgende taak.
- **Automatische snelheidskeuze**: tijdens de systeemcontrole meet Dadumi de doorvoer van de hardwaredecoder en -encoder van deze Mac (ongeveer 20 s) en bewaart die als apparaatprofiel. Als je een taak toevoegt, bepalen het profiel en een korte blik op de bron (ongeveer 2 s) in hoeveel delen (1–3) de tijdlijn wordt gesplitst voor parallel encoderen, en de werkelijke snelheid van voltooide taken wordt onthouden voor de volgende keer. Bij taken van 5 minuten of langer meet Dadumi de snelheid van gesplitst encoderen op de echte bron in plaats van die te voorspellen (ongeveer 8 s). Methoden met dezelfde kwaliteit worden automatisch gebruikt als ze minstens 15% sneller zijn; methoden die het resultaat veranderen (automatische kwaliteit → vaste bitsnelheid) worden in een keuzevenster aangeboden als ze merkbaar sneller zijn.
- **Bestandsnaamregel**: `{name}`, `{project}`, `{file}`, `{date}` (opnamedatum uit een bestandsnaam zoals `VID_20261004_…`), `{today}`. Als de naam al bestaat, wordt `_2`, `_3`… toegevoegd.
- Dadumi kijkt naar de chip, de cores, het geheugen en de beschikbare encoders van deze Mac en past automatisch **aanbevolen instellingen** toe.

![Venster voor snelheidskeuze](docs/images/speed-plan.jpg)

> Bij het toevoegen aan de wachtrij wordt de geschatte tijd van elke methode getoond op basis van metingen op deze Mac. De snelste methode met dezelfde kwaliteit is de standaard, en methoden die het resultaat veranderen, zijn gemarkeerd

### 5. Projecten en beveiligingen

- **Projectbestanden (`.dadumi`)**: bewaar de bewerkingsstatus, muziek en uitvoerinstellingen en open ze later weer. Lijst met recente projecten. `.minicut`-bestanden van de vroegere naam (MiniCut) openen nog steeds.
- **Automatisch bewaren**: ook zonder te bewaren blijft de laatste bewerkingsstatus behouden, zodat je verder kunt als je de app opnieuw opent.
- **Ontbrekende bronnen**: als een bronbestand weg is omdat een externe schijf is losgekoppeld of het bestand is verplaatst, wordt het gemarkeerd en kun je met "Koppel opnieuw…" de nieuwe locatie aanwijzen. Een bestand dat macOS heeft geblokkeerd, wordt niet als ontbrekend getoond; als je het opent, zie je waar je toegang kunt toestaan.
- **Controle van projectbestanden**: bij het openen van een projectbestand worden de bronpaden (alleen absolute paden), framesnelheden en uitvoerinstellingen gecontroleerd, zodat een projectbestand dat je van iemand anders krijgt geen andere opdrachten in de videoverwerking (ffmpeg) kan smokkelen.
- **Voorinstellingen**: bewaar uitvoerinstellingen en de muzieklijst onder een naam.
- **Bescherming van uitvoerbestanden**: tijdens het encoderen schrijft Dadumi naar een tijdelijk bestand (`.part`) en geeft het pas bij succes de definitieve naam. Ook als de app geforceerd wordt gestopt, worden achtergebleven ffmpeg-processen en tijdelijke bestanden opgeruimd. Stoppen tijdens het encoderen vraagt om bevestiging.

### 6. Systeemcontrole

![Systeemcontrole](docs/images/self-check.jpg)

> De releasebuild (v0.1.1, LGPL-ffmpeg 9.0.2). De software-encoders (x265 · x264) zitten er niet in, dus alleen die methode is verborgen, en meldingen bij voltooiing worden getoond als afhankelijk van de macOS-instellingen

Bij de eerste start (en altijd via Help > Systeemcontrole…) test de app de onderdelen die hij gebruikt echt: ffmpeg en ffprobe uitvoeren, hardware-testencoderingen in H.265/H.264, kwaliteitsanalyse (VMAF), schrijven naar de uitvoermap en vrije ruimte, en encodeerprestaties (doorvoer van hardwaredecoder en -encoder). Encodeermethoden die op deze Mac niet werken, worden in de opties geblokkeerd, en de aanbevolen instellingen worden daarop aangepast.

- **Uitvoermap**: als de uitvoermap op een externe schijf of NAS staat, of in de map Documenten, Bureaublad of Downloads, laat de automatische controle bij het starten die met rust, zodat er niet direct bij het starten om toestemming wordt gevraagd. Zulke mappen worden gecontroleerd als je de controle opnieuw uitvoert of iets aan de wachtrij toevoegt. Als de schijf niet is aangesloten, staat er "De schijf is niet verbonden".
- **Meldingen bij voltooiing**: zet je aan en uit in macOS bij Systeeminstellingen > Berichtgeving > Dadumi. De app kan niet zien of ze aan staan, dus hij verwijst je daarheen.

### 7. macOS-toestemmingen

- **De enige toestemming die nodig is, is toegang tot bestanden en mappen**: de mappen Bureaublad, Documenten en Downloads, SD-kaarten en externe schijven (verwisselbare volumes) en NAS (netwerkvolumes). Dadumi gebruikt geen toestemmingen voor Volledige schijftoegang, Foto's, camera, microfoon, schermopname of lokaal netwerk.
- **Vragen die uitleggen waarom**: als macOS om toegang vraagt, staat erbij waarom Dadumi die nodig heeft (om de video's en muziek te openen die je toevoegt, en om resultaten te bewaren in een uitvoermap die je kiest), in 16 talen.
- **Meteen op te lossen**: als iets mislukt omdat toegang is geblokkeerd, tonen de foutbalk, de encodeerwachtrij en de systeemcontrole waar je het toestaat, met een knop **"Open instellingen"** die Systeeminstellingen > Privacy en beveiliging > Bestanden en mappen opent.
- **Blijven behouden bij updates**: elke versie is ondertekend met dezelfde Developer ID, dus als je een nieuwe versie over de oude installeert, blijven de toestemmingen die je hebt gegeven behouden.

---

## Taal

De interface is beschikbaar in 16 talen: 한국어 (standaard) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- In het begin volgt Dadumi de **taal van macOS** (de eerste taal in Systeeminstellingen > Algemeen > Taal en regio). Als die taal niet wordt ondersteund, gebruikt de app Engels.
- Om dit te veranderen kies je een taal in het **taalmenu in de bovenste balk**, of via **Weergave > Taal (Language)** in de menubalk. De taal verandert meteen (ook de appmenu's) en wordt onthouden voor de volgende keer. Kies **Automatisch (systeemtaal)** om weer de taal van macOS te volgen.
- Onderdelen die macOS zelf tekent, zoals de knoppen in de panelen Open en Bewaar, volgen de taal van macOS. De redenen in de toegangsvragen van macOS voor mappen en schijven zitten ook in alle 16 talen in de app, dus die verschijnen in de taal van macOS.
- Opmerkingen en foutmeldingen van taken die al in de wachtrij stonden, blijven in de taal waarin ze zijn gemaakt.
- De vertalingen staan in `app/src/locales/<language>/*.json`; Koreaans (`ko`) is de bron. Vertalingen behalve het Koreaans zijn nog niet nagelezen door moedertaalsprekers. Als je teksten verandert, moeten alle talen dezelfde sleutels hebben; de catalogustest in `npx vitest run` vangt ontbrekende sleutels en placeholders op.

---

## Toetscombinaties

| Toets | Actie |
|---|---|
| `Space` | Speel af / Pauzeer (ook de knoppen ⏮ ▶ ⏭ onder de voorvertoning) |
| Indrukken en naar links/rechts slepen op de tijdlijn | De afspeelkop verplaatsen (overal op de tijdliniaal, het video- of muziekspoor). Klikt vast aan grenzen, begin, einde en I/O-markeringen |
| Slepen met `⌥` / met `⌘` | Fijne beweging op 1/10 van de snelheid / zonder vastklikken |
| Met twee vingers naar links/rechts vegen op het trackpad | De afspeelkop een klein stukje verschuiven (met `⌥`: nog fijner) |
| Over de tijdlijn bewegen | De scène (miniatuur) en tijd op die plek zien |
| `←` / `→` | Eén frame verder of terug (op de fps van de bron; met `Shift`: 5 seconden) |
| `Home` / `End` | Naar begin / einde |
| `B` | Splits bij afspeelkop |
| `Delete` | De geselecteerde fragmenten verwijderen (wat volgt schuift op) |
| `I` / `O` | Begin / einde van bereik |
| `Esc` | Deselecteer |
| `⌘Z` / `⇧⌘Z` | Herstel / Opnieuw |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Nieuw project / Open / Bewaar / Bewaar als |
| `⇧⌘I` / `⇧⌘M` | Voeg videobestanden toe / Voeg muziekbestanden toe |
| `⌘E` | Voeg toe aan wachtrij (volgens de uitvoermodus) |
| `⌘/` | Toetscombinaties en gebruik |

Toetscombinaties werken ook als een andere invoerbron (bijvoorbeeld Koreaans) actief is, omdat ze de fysieke toetsen volgen.

---

## Werkwijze

1. **Voeg bestanden toe** of sleep videobestanden naar het venster → ze worden op volgorde op de tijdlijn samengevoegd
2. Knip ongewenste delen met `B` en druk op `Delete` (of markeer een bereik met `I`/`O` en knip het bereik weg)
3. Kies bij meerdere clips de **uitvoermodus** — Voeg samen tot één (één video) / Eén per clip (één video per clip)
4. **Voeg muziek toe** → die vult automatisch de lengte van de video en wordt aan het eind afgekapt (kies desgewenst willekeurig of een startnummer)
5. Controleer de kleurstijl — kies er een in **Vergelijk kleurstijlen…** en pas die toe op alles (met Eén per clip kun je hem ook per clip instellen)
6. **Voeg toe aan wachtrij** (`⌘E`) → druk in de encodeerwachtrij op **Start encoderen**, volg de voortgang en krijg een melding als het klaar is

Ondersteunde formaten: video `mp4 mov m4v mkv avi mts m2ts`, muziek `mp3 wav m4a aac flac ogg aif aiff`.

---

## Vereisten

- **Mac met Apple Silicon** (arm64)
- **macOS 13 (Ventura) of nieuwer** — voor builds met de LGPL-ffmpeg voor distributie ([docs/runtime-deps.md](docs/runtime-deps.md)). Een lokale ontwikkelbuild (die Homebrew-ffmpeg kopieert) draait alleen op de macOS-versie van de Mac waarop hij is gebouwd, of nieuwer.
- Verder niets te installeren. ffmpeg en ffprobe zitten in de app.

## Installatie en eerste start

1. Download `Dadumi_<version>_aarch64.dmg` via [Releases](https://github.com/pathcosmos/dadumi/releases), open het en sleep Dadumi naar `Apps`. De app is ondertekend met Developer ID en genotariseerd door Apple, dus bij de eerste start wordt alleen één keer gevraagd om te bevestigen dat je een van internet gedownloade app wilt openen.
2. Bij de eerste start opent de systeemcontrole en meet die ongeveer 20 seconden lang de snelheid van hardware-encodering (er wordt alleen naar de tijdelijke map geschreven).
3. **Toegang tot bestanden en mappen toestaan**: macOS vraagt het de eerste keer dat Dadumi de map Bureaublad, Documenten of Downloads, een SD-kaart of externe schijf (verwisselbaar volume) of een NAS (netwerkvolume) opent. Klik op Sta toe. Updates behouden deze toestemmingen.
   - Heb je op Sta niet toe geklikt, zet het dan aan in **Systeeminstellingen > Privacy en beveiliging > Bestanden en mappen > Dadumi**. Als iets mislukt omdat toegang is geblokkeerd, verschijnt naast de fout een knop "Open instellingen".
   - Dadumi gebruikt geen Volledige schijftoegang, Foto's, camera, microfoon of schermopname.
   - Start de eerste taak vanaf een SD-kaart of NAS met het scherm ontgrendeld; op een vergrendeld scherm kan niemand de toestemmingsvraag beantwoorden.
4. **Meldingen bij voltooiing** zet je aan en uit in macOS bij Systeeminstellingen > Berichtgeving > Dadumi.
5. **Updates**: als er een nieuwe versie is, toont Dadumi bij het starten bovenaan in het midden van het venster een melding. Updates installeer je via het menu: klik in **Update > Zoek naar updates…** (of **Update > Dadumi 0.x installeren…** zodra er een nieuwe versie gevonden is) op **Werk nu bij**: Dadumi downloadt de update, vervangt zichzelf en start opnieuw (je bewerking en de wachtrij blijven behouden). Dadumi downloadt of installeert nooit uit zichzelf, en tijdens het encoderen kun je updaten zodra dat klaar is. Versie 0.1.2 en ouder hebben dit niet; vervang die één keer met de dmg.

## Bouwen

Ontwikkeltools: Node.js + pnpm, Rust, Python 3. Een lokale ontwikkelbuild heeft ook Homebrew-`ffmpeg` nodig.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` kopieert Homebrew-ffmpeg en de bibliotheken die het nodig heeft met `scripts/bundle-ffmpeg.py` naar `src-tauri/resources` en bouwt daarna de app (lokale ontwikkeling, GPL). Resultaat: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Vaste ondertekening (aanbevolen)**: een build zonder certificaat krijgt een ad-hoc-handtekening, waardoor macOS elke build als een andere app kan zien.
Als je sleutelhanger een certificaat voor codeondertekening bevat, geef dan bij het bouwen de SHA-1 (of naam) ervan mee in `APPLE_SIGNING_IDENTITY`.
De app (`tauri build`) en de meegeleverde ffmpeg en bibliotheken (`bundle-ffmpeg.py`) worden met hetzelfde certificaat ondertekend, en de designated requirement van de app
wordt "bundel-ID + certificaatnaam", zodat een opnieuw gebouwde app als dezelfde app wordt herkend.

1. Maak een certificaat (eenmalig): log in Xcode > Settings > Accounts in met je Apple ID → kies het team → Manage Certificates… → + → Apple Development. Een gratis Apple ID volstaat.
2. Zoek de SHA-1: de waarde van 40 tekens op de regel `Apple Development: <name> (<ID>)` van het onderstaande commando. Als twee certificaten dezelfde naam hebben, gebruik dan de SHA-1 in plaats van de naam.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Distributiebuilds werken op dezelfde manier (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Een Apple Development-certificaat is bedoeld voor ontwikkeling op je eigen Mac. Om aan anderen te distribueren heb je een Developer ID-certificaat en notarisatie nodig ([docs/distribution.md](docs/distribution.md)).
Controle: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` moet `Authority=Apple Development: …` en een `TeamIdentifier` tonen.

**Distributiebuild (macOS 13 of nieuwer, LGPL-ffmpeg)**: bouw de app en de dmg voor een GitHub-release met één commando.

```bash
pnpm build:release
```

Wat `scripts/build-release.py` doet:
- Downloadt de LGPL-ffmpeg uit de release [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), controleert die met de bijbehorende `.sha256` en voegt hem toe. Het bestand komt uit de GitHub Actions-workflow "Build ffmpeg" (of `scripts/build-ffmpeg.sh`). Om een bestand te gebruiken dat je al hebt, geef je `--prebuilt <tar.gz>` mee.
- Bouwt de app en de dmg in `app/src-tauri/target/dist/release/bundle/`, los van ontwikkelbuilds. Een draaiende ontwikkelbuild wordt niet overschreven, en de ontwikkel-ffmpeg (`src-tauri/resources`) wordt na afloop teruggezet.
- Controleert of de handtekening van de bundel intact is, of ffmpeg LGPL is en alleen systeembibliotheken gebruikt, of de minimale macOS-versie 13 is en of de licenties zijn meegeleverd. Als een controle mislukt, worden de problemen opgesomd en stopt het script met een fout.

Zonder certificaat krijgt de hele bundel een ad-hoc-handtekening (`signingIdentity: "-"` in `tauri.conf.json`). Omdat die niet genotariseerd is, moeten mensen die hem downloaden één keer op **Systeeminstellingen > Privacy en beveiliging > Open toch** klikken.

**Ondertekening met Developer ID en notarisatie (na aanmelding bij het Apple Developer Program, aanbevolen)**: maakt een dmg die zonder waarschuwingen opent.

1. Certificaat (eenmalig): Xcode > Settings > Accounts > selecteer het team > Manage Certificates… > + > **Developer ID Application**. Alleen de Account Holder kan het aanmaken.
2. Notarisatie-account (eenmalig): maak een app-specifiek wachtwoord aan via appleid.apple.com > Sign-In and Security > App-Specific Passwords en bewaar het daarna in de sleutelhanger (er wordt om het wachtwoord gevraagd). Je Team ID staat onder developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Bouw en geef daarbij de SHA-1 van het certificaat `Developer ID Application: …` mee:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

De app en de meegeleverde ffmpeg worden ondertekend met de hardened runtime en een beveiligde tijdstempel (beide vereist voor notarisatie), en het notarisatieprofiel wordt gecontroleerd voordat de build begint. Als de controles slagen, wordt de dmg ondertekend, ter notarisatie ingediend (meestal een paar minuten), gestapled en met Gatekeeper gecontroleerd op "Notarized Developer ID". Als Apple hem afwijst, toont het script het logboek van Apple en stopt het. Gebruik `--notary-profile` voor een andere profielnaam, of `--no-notarize` om alleen de ondertekening te testen.
Distribueer geen app die met `pnpm build:app` is gebouwd (lokale ontwikkeling, GPL).

**Bestanden voor automatische updates**: bij notarisatie maakt het script ook `Dadumi_<versie>_aarch64.app.tar.gz`, `.sig` en `latest.json` in `release/bundle/updater/` (de app wordt apart genotariseerd en geniet, daarna verpakt en ondertekend). Geïnstalleerde kopieën lezen `latest.json` uit de nieuwste GitHub-release, dus upload deze drie bestanden samen met de dmg naar de release. De sleutel voor het ondertekenen van updates staat los van Apple-certificaten: maak hem één keer aan (hieronder) en zet de inhoud van het `.pub`-bestand in `plugins.updater.pubkey` in `tauri.conf.json`. **Raak je de sleutel kwijt, dan kun je geïnstalleerde kopieën geen updates meer sturen**, dus maak een back-up. Sleutelpad: `--updater-key`; wachtwoord: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` of het sleutelhangerobject `dadumi-updater`; zonder deze bestanden: `--no-updater` ([docs/distribution.md](docs/distribution.md), sectie 10, in het Koreaans).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

De LGPL-build heeft geen x264 of x265, dus de modus "Software 2-pass" is verborgen. De standaardmodus (hardware-HEVC met automatische kwaliteit) wordt daar niet door beïnvloed.

Uitvoeren in ontwikkelmodus:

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

Tests die echte video encoderen (`src/core/e2e*.test.ts`) draaien alleen als je het pad van een voorbeeldvideo in een omgevingsvariabele opgeeft.

## Structuur

```
app/
  src/core/         kernlogica: bewerken, muziekindeling, kleurcorrectie, opdrachten samenstellen, wachtrij, kwaliteit afstemmen (met tests)
  src/components/   UI-componenten (tijdlijneditor, uitvoerinstellingen, wachtrij, kleurvergelijking, systeemcontrole)
  src/i18n/         i18next-configuratie, taalkeuze en de catalogustest
  src/locales/      UI-teksten per taal (ko = bron; native.json wordt door de Rust-kant gebruikt)
  src-tauri/        Rust-backend (ffmpeg uitvoeren en voortgang, bestanden, menu's, afsluiten)
  scripts/          scripts voor het bundelen van ffmpeg
docs/               ontwerp- en verbeterplannen, controles voor distributie en publicatie, runtime-afhankelijkheden (in het Koreaans)
```

Gebouwd met [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite en [i18next](https://www.i18next.com); videoverwerking door [FFmpeg](https://ffmpeg.org).

## Documenten (in het Koreaans)

- [docs/agents.en.md](docs/agents.en.md) (Engels) — Dadumi gebruiken vanuit AI-agents (Claude, Codex, …): de MCP-server koppelen, bestanden overdragen met `open`, de indeling van het projectbestand (.dadumi) en het bijbehorende [JSON-schema](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — verder ontwikkelen op een andere Mac: tools, bouwen, tests, meet- en testmodi
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — metingen en resultaten van encodeerprestaties, doeltekst voor het volgende werk (sectie 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — verbeterplan en resultaten
- [docs/distribution.md](docs/distribution.md) — GitHub-releases en distributie via de App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — onderdelen die tijdens het draaien nodig zijn en hoe ffmpeg wordt geleverd
- [docs/publish-check.md](docs/publish-check.md) — controles voor de openbaarmaking, onderzoek naar naam en handelsmerk

## Wijzigingen

Zichtbare functies per datum (nieuwste eerst). De volledige geschiedenis staat in de [Koreaanse README](README.md#변경-이력).

### 2026-11-30
- **Uitleg over toestemmingen bij de eerste installatie**: als macOS om toegang tot een map of schijf vraagt, staat er nu bij waarom, in 16 talen (Info.plist en `InfoPlist.strings`). Als toegang is geblokkeerd, tonen foutmeldingen, de wachtrij en de systeemcontrole waar je het toestaat, met een knop "Open instellingen". De automatische controle bij het starten raakt een uitvoermap op een externe schijf, een NAS of in de map Documenten niet meer aan, zodat er niet direct bij het starten een vraag verschijnt. Door macOS geblokkeerde bronnen worden niet meer als "origineel ontbreekt" getoond, een uitvoermap op een losgekoppelde schijf meldt nu "De schijf is niet verbonden" in plaats van "toegang geweigerd", en de meldingsregel in de systeemcontrole, die altijd "Toegestaan" zei, verwijst nu naar Systeeminstellingen.
- **Releasebuilds**: `pnpm build:release` bouwt met de LGPL-ffmpeg, controleert ondertekening, licenties en de minimale macOS-versie, en notariseert als er een Developer ID-certificaat is. Eerste release: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Controle van projectbestanden**: de framesnelheidsexpressie, instellingen en bronpaden in projectbestanden worden gecontroleerd, zodat een gemanipuleerd bestand geen ffmpeg-filters kan toevoegen.
- **Nummers beluisteren vanuit de muzieklijst** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): een knop ▶/■ bij elk nummer speelt alleen dat nummer af, één tegelijk.
  - Onder het spelende nummer een voortgangsbalk met golfvorm en de tijd; klik op de balk om te springen.
  - Het nummer dat aan het einde van de video wordt afgekapt, krijgt "Afkapping bij … beluisteren", dat de 10 seconden voor de afkapping afspeelt met dezelfde fade-out als de encodering en stopt bij de afkapping, gemarkeerd met een oranje lijn op de balk.
  - Speelt op de gelijkgetrokken luidheid als "Gelijke luidheid per nummer" aan staat (alle nummers met dezelfde verhouding zachter als er een boven 100% zou komen), en de lijst en de hoofdvoorvertoning stoppen elkaar zodat ze nooit samen spelen.
  - Nieuwe teksten in alle 16 talen.
- **Filmstrip** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): fragmenten op het videospoor tonen beelden van de scènes, en bewegen over of slepen op de tijdlijn toont de scène en tijd op die plek.
  - Eén ffmpeg-doorgang leest alleen keyframes (hardwaredecodering, lage prioriteit) en schrijft elke 2 seconden een beeld, gecachet per bestand (pad, grootte, wijzigingstijd). Sets die 60 dagen niet zijn gebruikt en alles boven 1 GB worden bij het starten verwijderd.
  - Terwijl de beelden worden gemaakt, verschijnen de al gemaakte beelden elke 1,5 seconde. Een bron van 30 minuten op een SD-kaart heeft meer dan 20 minuten nodig om klaar te zijn, en voorheen was er tot dan niets te zien.
  - **Gebruikte delen eerst**: beelden werden nog steeds vanaf het begin van het bestand gemaakt, dus als de tijdlijn een laat deel gebruikte (zeg minuut 24), kwamen de beelden daarvan pas na meer dan 20 minuten en bleef het fragment tot dan een donkere lege plek. Nu krijgen de gebruikte delen (5 seconden rond elk fragment) eerst ongeveer 40 beelden per bestand door direct naar die tijden te springen (ongeveer 0,6 s per beeld), en het aanvullen op volgorde begint pas als elk bestand dit heeft gedaan. Met drie 4K-bronnen van 30 minuten op een SD-kaart waren de gebruikte delen in 15–25 seconden per bestand gevuld, alle drie binnen een minuut (voorheen: meer dan 25 minuten per bestand). Als beide stappen tegelijk dezelfde bron lezen, worden ze op een SD-kaart allebei trager, dus ze draaien na elkaar.
  - Plekken zonder beeld houden de balk in de clipkleur in plaats van een donkere lege plek.
  - Als je de app afsluit, stopt ook de ffmpeg die de beelden maakt.
- **Onnodig schalen overslaan** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): een clip die al overeenkomt met de uitvoer (grootte, limited range, vierkante pixels, geen rotatie) wordt zonder scale/pad geëncodeerd. Alles wat onbekend is, houdt de volledige keten; de waarden worden in projectbestanden bewaard (en opnieuw gelezen als een bestand opnieuw wordt gekoppeld). Testencoderingen voor de kwaliteitscontrole gebruiken hetzelfde filter.
- **Taal bij de eerste start** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): het eerste scherm en de systeemcontrole flitsen niet meer in het Koreaans; zonder bewaarde keuze start de app in de taal van macOS (Engels als die niet wordt ondersteund).
- **Vaste ondertekening voor ontwikkelbuilds**: met `APPLE_SIGNING_IDENTITY` ingesteld worden de meegeleverde ffmpeg, ffprobe en bibliotheken met hetzelfde certificaat ondertekend als de app, zodat macOS een nieuwe build als dezelfde app ziet (zie [Bouwen](#bouwen)).
- **Geen restanten in uitvoermappen op een NAS**: de schrijfcontrole van de uitvoermap laat geen `._.dadumi-check-…`-bestanden meer achter op SMB-volumes.

### 2026-11-29
- **De afspeelkop slepen**: bij grote verplaatsingen wordt eerst het dichtstbijzijnde keyframe getoond, zodat zelfs 4K-bronnen meteen volgen, en bij stilhouden of loslaten komt het exacte frame. Hij klikt vast aan grenzen, begin, einde en I/O-markeringen (`⌘`: uit), `⌥` geeft fijne beweging op 1/10 van de snelheid, en een veeg op het trackpad verschuift hem een klein stukje. Een stap met een pijltoets is één frame op de fps van de bron.
- **Muziek in de voorvertoning**: als er muziek is toegevoegd, speelt de voorvertoning de ingestelde muziek in plaats van het originele geluid (of gemengd ermee als het is behouden), op dezelfde plekken, niveaus en fades als de encodering.
- **Talen**: de interface is beschikbaar in 16 talen, volgt standaard de taal van macOS en kan worden gewisseld in de bovenste balk of via Weergave > Taal (Language).
- **Uitvoermodus**: elk project kiest "Voeg samen tot één / Eén per clip", en "Voeg toe aan wachtrij" volgt die keuze.
- **Kleurstijlen**: stijlen per clip kies je alleen met "Eén per clip". Voeg samen tot één gebruikt één stijl, met per clip alleen "Geen correctie".
- **Herkomst van wachtrijtaken**: elke taak toont uit welk project en welke modus hij komt, en bij Eén per clip ook welke clip het is.
- **Willekeurige muziek**: nummers worden zo geschud dat hetzelfde nummer nooit twee keer achter elkaar speelt; "Schud opnieuw" maakt een nieuwe volgorde. Met Eén per clip krijgt elke video een andere volgorde.
- **Startnummer**: kies het nummer dat helemaal aan het begin speelt, in lijstvolgorde of willekeurig.
- **Snelheidskeuze voor lange taken**: taken van 5 minuten of langer meten de snelheid van gesplitst encoderen op de echte bron (schatting binnen ±5% voor een taak van 30 minuten op een Mac mini M6).
- **Voortgang van Voeg toe aan wachtrij**: na "Voeg toe aan wachtrij" (⌘E) toont de app elke stap tot de taak in de wachtrij staat (snelheidstests, controles van decoderen/lezen/schrijven, wachten op de apparaatbenchmark) met verstreken tijd, voortgang en resterende tijd, en bevestigt daarna met "✓ Toegevoegd aan de wachtrij". De knop is vergrendeld tijdens het toevoegen, en "Annuleren" stopt een meting meteen.
- **Onderbalk van het tabblad Encodeerwachtrij**: toont "▶ Start encoderen / ⏸ Pauzeer" en "Wis voltooide" in plaats van "Voeg toe aan wachtrij". Annuleren en verwijderen per taak blijven in de lijst.

## Licentie en kennisgevingen

- De code van Dadumi valt onder de [MIT-licentie](LICENSE).
- De FFmpeg die met de app wordt meegeleverd, draait als een afzonderlijk programma. Distributiebuilds gebruiken **LGPL**-ffmpeg en bevatten de licentietekst en build-informatie (`Contents/Resources/licenses/`). De Homebrew-ffmpeg in lokale ontwikkelbuilds is **GPLv3** met x264 en x265 en wordt daarom niet voor distributie gebruikt.
- Dadumi is niet gelieerd aan Blackmagic Design of DaVinci Resolve.

## Naam

"Dadumi" (다듬이) is een traditioneel Koreaans gereedschap om stof glad te kloppen, en het woord komt van "다듬다" (bijwerken, verfijnen). De app is vernoemd naar wat hij doet: opgenomen video's knippen en samenvoegen en ze bijwerken tot één geheel. De vroege ontwikkelnaam was MiniCut (gewijzigd omdat er apps en projecten met die naam bestaan; zie [docs/publish-check.md](docs/publish-check.md) sectie 6).
