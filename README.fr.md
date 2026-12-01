<p align="center"><img src="docs/images/logo.png" width="128" alt="Icône de Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · **Français** · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — un éditeur vidéo léger pour macOS pour couper, peaufiner et finaliser · by pathcosmos

**Assemblez plusieurs vidéos, coupez ce qui ne sert pas, posez de la musique à la place du son d'origine, harmonisez les couleurs automatiquement et encodez — le tout sur un seul écran, dans un éditeur vidéo léger pour macOS.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=t%C3%A9l%C3%A9charger&style=for-the-badge" alt="Télécharger la dernière version"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Télécharger la dernière version (.dmg)</a></b><br>Mac avec puce Apple Silicon · macOS 13 ou ultérieur · signé avec un Developer ID et notarisé par Apple · gratuit (MIT)</p>

Sur la page de la version, téléchargez `Dadumi_<version>_aarch64.dmg` sous **Assets**. ffmpeg est inclus dans l'app : il n'y a rien d'autre à installer. Pour l'installation et les autorisations demandées au premier lancement, voir [Installation et premier lancement](#installation-et-premier-lancement).

Dadumi a été conçu pour une tâche répétitive : passer de « nombreux fichiers enregistrés » à « une vidéo prête à publier », par exemple des images de voyage ou de conduite. Les étapes qu'on répète à chaque fois dans un éditeur lourd — créer un clip composé, couper, supprimer la piste de voix, enchaîner des morceaux et les ajuster à la durée de la vidéo, corriger les couleurs automatiquement, ajouter à la file de rendu — se résument à quelques clics.

![Fenêtre principale de Dadumi](docs/images/main.jpg)

> À gauche : mode de sortie, liste des clips (clips composés compris) et liste de musiques · Au centre : aperçu avec correction colorimétrique et timeline unique (pistes vidéo et musique) · À droite : réglages de sortie et file d'encodage
>
> Les captures d'écran montrent l'interface en coréen. L'app peut s'afficher en 16 langues — voir [Langue](#langue).
>
> Ce README est traduit à partir des versions coréenne et anglaise et n'a pas encore été relu par un locuteur natif.

---

## En un coup d'œil

| Ce que vous faisiez (dans un éditeur classique) | Dans Dadumi |
|---|---|
| Placer les fichiers sur la timeline et les regrouper en clip composé | Déposez les fichiers : ils sont assemblés dans l'ordre ; « Tout en clip composé » en fait un seul clip |
| Couper avec la lame, supprimer, puis refermer le vide | Coupez avec `B` et appuyez sur `Delete` — le segment suivant se décale automatiquement |
| Regrouper à nouveau en clip composé | Relancez « Créer un clip composé » et les segments scindés sont réunis |
| Supprimer la piste de voix d'origine | Par défaut, le son d'origine est retiré et seule la musique est utilisée. Vous pouvez aussi conserver le son d'origine et le mixer avec la musique (avec réglage du volume) |
| Enchaîner des morceaux et les couper à la durée de la vidéo | La musique couvre la vidéo dans l'ordre de la liste ou en aléatoire (en se répétant si besoin) et est coupée à la fin de la vidéo ; choix d'un morceau de départ ; fondus d'ouverture et de fermeture |
| Cliquer sur le bouton de correction colorimétrique « Auto » | Une correction fixe par clip (fichier ou clip composé), 6 styles |
| Exporter chaque fichier séparément | Mode de sortie « Un par clip » — une vidéo par clip avec la même musique et les mêmes réglages |
| Ajouter à la file de rendu et encoder | Ajouter à la file → encodage matériel, qualité ajustée automatiquement pour chaque vidéo |

---

## Fonctionnalités

### 1. Montage — une timeline unique

- Les fichiers vidéo ajoutés sont assemblés dans l'ordre sur une seule timeline. Modifiez l'ordre des clips avec ↑ ↓ dans la liste.
- **Lame (`B`)** : scinde le segment à la tête de lecture.
- **Suppression avec décalage (`Delete`)** : supprimer le segment sélectionné ramène les segments suivants vers l'avant pour qu'ils soient lus juste après.
- **Couper une plage (`I` / `O`)** : marquez un début et une fin, puis supprimez uniquement cette plage d'un coup.
- **Raccourcir les segments** : faites glisser l'une des extrémités d'un segment pour changer sa durée.
- **Pellicule** : chaque segment de la piste vidéo affiche de petites images de ses scènes (la fine bande du haut garde la couleur du fichier). Survolez la timeline pour voir la scène et le temps à cet endroit juste au-dessus ; cela s'affiche aussi pendant un glissement, pour savoir où vous êtes avant que la source 4K ne suive. Les images sont créées en arrière-plan, en deux étapes, quand vous ajoutez un fichier. D'abord, les **parties utilisées par la timeline** (plus 5 secondes autour de chaque segment) reçoivent environ 40 images par fichier en sautant directement à ces instants (15 à 25 secondes par fichier, même pour une source 4K de 30 minutes sur carte SD). Une fois cette étape terminée pour tous les fichiers, chaque fichier est lu en entier dans l'ordre, à raison d'une image toutes les 2 secondes (seules les images clés sont lues : environ 1 seconde par minute de 4K sur le SSD interne, plus de 20 minutes pour une source de 30 minutes sur carte SD). Les images s'affichent dès qu'elles sont prêtes, et les endroits qui n'en ont pas encore gardent la simple barre de couleur du clip. Si vous étirez un segment vers une partie sans images, cette partie est de nouveau traitée en priorité. Les images terminées sont conservées dans le dossier de cache de l'app (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) et s'affichent immédiatement la fois suivante. Celles qui n'ont pas servi depuis 60 jours, ainsi que tout ce qui dépasse 1 Go, sont supprimées au démarrage de l'app.
- **Clip composé** : regroupe les segments choisis (même issus de plusieurs fichiers) ou toute la timeline en un seul clip. Il occupe une seule ligne dans la liste de gauche et se déplace, se retire et se corrige en couleur comme un tout. On peut toujours y scinder et supprimer, et relancer « Créer un clip composé » réunit les segments scindés. Comme il s'agit d'une fusion définitive en vue de l'encodage, il **ne peut pas être dégroupé** (seul un clip composé tout juste créé peut être annulé) ; Dadumi explique d'abord ce qui va changer et demande confirmation.
- **Mode de sortie** : avec deux clips ou plus, choisissez au-dessus de la liste de gauche entre **Tout en un** (toute la timeline en une seule vidéo) et **Un par clip** (une vidéo par clip avec la même musique et les mêmes réglages). Ce choix est enregistré dans le fichier de projet, et « Ajouter à la file » crée les tâches en conséquence. Chaque tâche de la file indique de quel projet elle vient et comment (pour Un par clip, de quel clip il s'agit).
- Cliquez sur un segment pour le sélectionner, `Shift`/`⌘`-clic pour en sélectionner plusieurs, clic droit pour un menu.
- Annuler / Rétablir (`⌘Z` / `⇧⌘Z`).

![Pellicule de la timeline et aperçu de la position](docs/images/timeline-preview.jpg)

> Chaque segment de la piste vidéo affiche une pellicule des scènes à cet endroit (bande de couleur du fichier en haut, clip composé sélectionné entouré de blanc), avec la piste musicale et sa forme d'onde en dessous. La scène et le temps (0:55.21) sous le pointeur de la souris apparaissent juste au-dessus de la timeline

### 2. Musique — remplacer ou mixer le son d'origine, à la bonne durée

![Panneau Musique et timeline](docs/images/music.jpg)

> Aléatoire avec un morceau de départ (morceau 1), l'ordre de lecture réel (1 → 2), l'égalisation de la sonie par morceau (LUFS), l'indication que le morceau 2 est coupé à 4:09 et que le morceau 3 n'est pas utilisé, et la piste musicale avec ses formes d'onde sur la timeline

- Par défaut, le son d'origine de la vidéo est retiré et seule la musique est ajoutée. Activez **Conserver le son original de la vidéo** pour garder le son d'origine et le mixer avec la musique ; réglez le volume de chacun entre 0 et 200 % (double-cliquez sur un curseur pour revenir à 100 %). Vous pouvez aussi garder uniquement le son d'origine, sans musique. Les passages issus de fichiers sources sans son sont remplis de silence.
- Les morceaux sont enchaînés dans l'ordre de la liste, et si la musique est plus courte que la vidéo, elle **se répète à partir du premier morceau pour la couvrir** (désactivable).
- **Aléatoire** : avec deux morceaux ou plus, choisissez « Ordre de la liste / Aléatoire ». Le mode aléatoire mélange tous les morceaux une fois par tour : chaque autre morceau est joué une fois avant qu'un morceau ne revienne, et le même morceau n'est jamais joué deux fois de suite (avec un seul morceau, celui-ci se répète). L'ordre mélangé est enregistré dans le projet, de sorte que la timeline, les informations et le résultat encodé concordent, et le panneau Musique affiche l'ordre de lecture réel. « Remélanger » crée un nouvel ordre. Avec le mode de sortie « Un par clip », chaque vidéo reçoit un ordre différent. La coupe à la durée de la vidéo fonctionne comme pour l'ordre de la liste.
- **Morceau de départ** : le bouton « Départ » de chaque morceau choisit le morceau joué au tout début. Dans l'ordre de la liste comme en aléatoire, la vidéo commence par ce morceau et le reste du premier tour est complété par les autres morceaux (le morceau de départ ne revient pas tout de suite). À partir du tour suivant, le morceau de départ se répète comme les autres.
- La musique est coupée à la fin de la vidéo. Le début reçoit un **fondu d'ouverture** et la fin un **fondu de fermeture**, chacun avec sa propre durée en secondes (par défaut : ouverture 0 s · fermeture 3 s). Les zones de fondu apparaissent plus sombres sur la piste musicale de la timeline.
- Activez **Égaliser la sonie des morceaux** pour mesurer la sonie de chaque morceau et les ramener tous à -16 LUFS. La liste indique de combien chaque morceau est relevé ou abaissé, et les crêtes des morceaux relevés sont limitées pour éviter l'écrêtage (jusqu'à +15 dB).
- Si la musique est plus longue que la vidéo, le panneau Musique indique **quel morceau est coupé et à quel moment**, et quels morceaux ne sont pas utilisés (chaque morceau est marqué « Coupé à … » ou « Non utilisé »). Si elle est plus courte, il indique combien de tours elle se répète ou, si la répétition est désactivée, combien de secondes de silence restent à la fin.
- La piste musicale sous la timeline montre jusqu'où va chaque morceau et sa **forme d'onde (sonie)**. Un morceau coupé porte une ligne orange à son extrémité droite. Les formes d'onde prennent quelques secondes à créer la première fois, puis sont enregistrées.
- Quand vous ajoutez de la musique, **l'aperçu la joue aussi** : les morceaux placés sur la piste musicale de la timeline sont joués à leur position, avec les mêmes fondus, le même volume de musique et la même égalisation de sonie par morceau qu'à l'encodage. Si le son d'origine est retiré, vous n'entendez que la musique ; s'il est conservé, vous entendez les deux mixés. Sans musique, vous entendez le son d'origine. (Les réglages au-delà de 100 % sont réduits ensemble dans l'aperçu pour garder le même équilibre ; la limitation des crêtes n'existe que dans le résultat encodé.)
- **Écouter les morceaux depuis la liste de musiques** : le bouton ▶ de chaque morceau joue ce seul morceau depuis le début. Un seul morceau est joué à la fois (cliquer sur un autre arrête le premier), et un nouveau clic (■) l'arrête. Le bouton est désactivé pour les morceaux dont le fichier est introuvable.
  - **Barre de progression** : sous le morceau en cours, vous voyez toute sa forme d'onde, la partie déjà jouée et le temps (`0:14 / 2:30`). Cliquez sur la barre pour y sauter.
  - **Écouter la coupe** : le morceau coupé à la fin de la vidéo a un bouton « Écouter la coupe à 0:30 ». Il joue à partir de 10 secondes avant la coupe (ou à partir du début du fondu de fermeture s'il est plus long), avec le même fondu qu'à l'encodage, et s'arrête à la coupe. La barre marque la coupe d'une ligne orange et assombrit ce qui suit. Vous pouvez ainsi vérifier tout de suite que le dernier morceau ne se termine pas de façon maladroite.
  - **Sonie égalisée** : quand « Égaliser la sonie des morceaux » est activé, chaque morceau est joué à son niveau égalisé. Un lecteur ne peut pas dépasser 100 % : si un morceau doit être relevé, tous les morceaux sont abaissés dans la même proportion, et les écarts entre morceaux restent les mêmes qu'à l'encodage.
  - **Séparé de l'aperçu** : écouter dans la liste met en pause l'aperçu principal, et lancer l'aperçu arrête la liste, pour que les deux ne se chevauchent jamais.

![Écoute d'un morceau dans la liste de musiques](docs/images/music-listen.jpg)

> Écoute de l'endroit où le morceau 2 est coupé : le bouton Arrêter et la barre de progression en forme d'onde (ligne blanche = position 4:02, ligne orange = 4:09, où la fin de la vidéo le coupe, assombri au-delà)

### 3. Couleur — correction automatique analysée par clip

![Comparaison des styles de couleur](docs/images/color-compare.jpg)

> Une scène de conduite sous un ciel bleu comparée entre l'original et les 6 styles, rendus avec exactement les filtres d'encodage. « Suggéré » a choisi Ciel dégagé pour ce fichier. Comme le mode de sortie est « Un par clip », vous pouvez choisir à quoi l'appliquer (ce fichier uniquement / tout)

- Quand vous ajoutez un fichier, Dadumi mesure la plage de luminosité, la luminosité moyenne et la saturation en plusieurs points et construit une **correction fixe** (contraste, luminosité, saturation) pour ce fichier. Elle ne scintille pas d'une scène à l'autre et comporte des limites contre la surcorrection. **Un clip composé utilise une seule correction qui pondère les mesures de ses fichiers selon la durée utilisée de chacun.**
- **6 styles** : Suggéré (auto) · Naturel · Standard · Éclatant · Ciel dégagé · Nuit. « Suggéré » choisit Nuit pour les clips sombres (il ne relève pas la luminosité, ce qui limite le bruit), Ciel dégagé quand un ciel bleu est nettement visible dans la partie haute de l'image, et Standard pour le reste.
- **Ciel dégagé** : augmente la saturation des bleus et des bleus ciel et assombrit légèrement, ce qui rend le ciel profond et riche et les autres couleurs un peu plus vives. Il ne traite que les plans de chrominance, et il est donc presque aussi rapide que Standard.
- **Fenêtre Comparer les styles de couleur** : rend l'image courante dans chaque style avec les mêmes filtres que l'encodeur et les affiche côte à côte. Avec « Un par clip », vous choisissez à quoi l'appliquer : ce fichier (clip composé) uniquement / les clips des segments sélectionnés / tout. Avec « Tout en un », il s'applique à tout (réglage du projet).
- **Styles par clip** : quand le mode de sortie est « Un par clip », vous pouvez définir un style pour chaque clip (fichier ou clip composé) dans la liste de gauche ou utiliser la suggestion. Avec « Tout en un », un seul style est utilisé pour que l'aspect du résultat ne soit pas disparate, et par clip vous pouvez seulement choisir « Aucune correction » (les styles définis auparavant par clip sont affichés dans la liste et peuvent être effacés).
- L'intensité (0–100 %), l'« Aperçu de la correction » dans le lecteur et les LUT 3D externes (`.cube`) sont aussi pris en charge.

### 4. Encodage — accélération matérielle et qualité automatique

![File d'encodage](docs/images/queue.jpg)

> Trois tâches ajoutées avec « Un par clip » : chaque tâche indique sa provenance (projet · Un par clip n/3 · clip), la progression, le temps restant, la taille estimée, si elle est scindée pour un encodage en parallèle, et le résultat de la qualité auto (VMAF 93.9, cible atteinte)

- **Par défaut, la sortie a la même résolution et la même fréquence d'images que la source** (les fréquences fractionnaires comme 60000/1001 sont conservées telles quelles). Vous pouvez passer en 4K, 1080p, 720p ou à une autre fréquence d'images si besoin.
- **Qualité auto (par défaut)** : utilise l'encodeur matériel HEVC (10 bits) d'Apple Silicon. Au démarrage d'une tâche, Dadumi encode quelques passages de la vidéo à titre d'essai et trouve, à l'aide du **score de qualité VMAF**, les réglages qui atteignent la qualité cible. Niveaux de qualité : Équilibrée (VMAF 93, plafond moyen 60 Mbps) / Haute qualité (VMAF 96, plafond 90 Mbps).
- Autres modes : **Débit fixe** (H.265/H.264, matériel/logiciel) et **Logiciel 2 passes (x265)**.
- **File d'encodage** : empilez plusieurs tâches, elles sont traitées tour à tour **une fois que vous appuyez sur « Lancer l'encodage »** (ajouter une tâche ne la lance pas, et la file s'arrête de nouveau quand tout est terminé). Quand des tâches attendent d'être lancées, l'onglet affiche « N en attente ». Progression, temps restant, taille de fichier estimée, pause, annulation, notification à la fin, Afficher dans le Finder. La file est restaurée quand vous rouvrez l'app.
- **Accélération matérielle** : le décodage de la source se fait aussi en matériel (VideoToolbox), et l'encodeur matériel fonctionne en mode priorité à la vitesse (mesuré sur M4 Max en 4K60 : 1.85× → 2.33×, VMAF -0.2).
- **Éviter les mises à l'échelle inutiles** : à l'ajout d'un fichier, sa plage de couleurs (limitée/complète), son rapport d'aspect des pixels et sa rotation sont lus. Si un clip a déjà la taille de sortie et qu'il est confirmé en plage limitée, en pixels carrés et sans rotation, il est encodé sans scale/pad. Si une valeur est inconnue (anciens fichiers de projet compris), toute la chaîne est exécutée comme avant. L'image est identique (les 300 images concordent sur une sortie 10 bits en plage limitée) ; les originaux de caméra sont en plage complète, donc cela ne s'applique pas à eux.
- **L'encodage continue en votre absence** : le Mac ne se met pas en veille pendant l'encodage (l'écran peut s'éteindre), et la file passe à la tâche suivante même écran éteint.
- **Choix automatique de la vitesse** : lors de la vérification du système, Dadumi mesure le débit du décodeur et de l'encodeur matériels de ce Mac (environ 20 s) et l'enregistre comme profil de l'appareil. Quand vous ajoutez une tâche, ce profil et un bref examen de la source (environ 2 s) déterminent en combien de parties (1 à 3) la timeline est scindée pour l'encodage en parallèle, et la vitesse réelle des tâches terminées est mémorisée pour la fois suivante. Pour les tâches de 5 minutes ou plus, Dadumi mesure la vitesse de l'encodage scindé sur la source réelle au lieu de la prédire (environ 8 s). Les méthodes de même qualité sont utilisées automatiquement quand elles sont au moins 15 % plus rapides ; les méthodes qui changent le résultat (qualité auto → débit fixe) sont proposées dans une boîte de dialogue de choix quand elles sont nettement plus rapides.
- **Règle de nommage des fichiers** : `{name}`, `{project}`, `{file}`, `{date}` (date d'enregistrement tirée d'un nom de fichier comme `VID_20261004_…`), `{today}`. Si le nom est déjà pris, `_2`, `_3`… est ajouté.
- Dadumi examine la puce, les cœurs, la mémoire et les encodeurs disponibles de ce Mac et applique automatiquement des **réglages recommandés**.

![Boîte de dialogue de choix de la vitesse](docs/images/speed-plan.jpg)

> Lors de l'ajout à la file, le temps estimé de chaque méthode est affiché d'après des mesures faites sur ce Mac. La méthode la plus rapide de même qualité est choisie par défaut, et les méthodes qui changent le résultat sont signalées

### 5. Projets et garde-fous

- **Fichiers de projet (`.dadumi`)** : enregistrez l'état du montage, la musique et les réglages de sortie, et rouvrez-les. Liste des projets récents. Les fichiers `.minicut` de l'ancien nom (MiniCut) s'ouvrent toujours.
- **Enregistrement automatique** : même sans enregistrer, le dernier état du montage est conservé, et vous pouvez reprendre en rouvrant l'app.
- **Sources manquantes** : si un fichier source a disparu parce qu'un disque externe a été débranché ou que le fichier a été déplacé, il est signalé et « Reconnecter… » permet d'indiquer son nouvel emplacement. Un fichier bloqué par macOS n'est pas affiché comme manquant ; l'ouvrir indique où autoriser l'accès.
- **Vérification des fichiers de projet** : à l'ouverture d'un fichier de projet, les chemins des sources (chemins absolus uniquement), les fréquences d'images et les réglages de sortie sont vérifiés, pour qu'un fichier de projet reçu de quelqu'un d'autre ne puisse pas glisser d'autres commandes dans le traitement vidéo (ffmpeg).
- **Préréglages** : enregistrez les réglages de sortie et la liste de musiques sous un nom.
- **Protection des fichiers de sortie** : pendant l'encodage, Dadumi écrit dans un fichier temporaire (`.part`) et ne le renomme avec le nom final qu'en cas de réussite. Même si l'app est quittée de force, les processus ffmpeg et fichiers temporaires restants sont nettoyés. Quitter pendant un encodage demande une confirmation.

### 6. Vérification du système

![Vérification du système](docs/images/self-check.jpg)

> La version de distribution (v0.1.1, ffmpeg LGPL 9.0.2). Les encodeurs logiciels (x265 · x264) ne sont pas inclus, donc seule cette méthode est masquée, et les notifications de fin sont indiquées comme suivant les réglages de macOS

Au premier lancement (et à tout moment via Aide > Vérification du système…), l'app teste réellement les composants qu'elle utilise : exécution de ffmpeg et ffprobe, encodages de test matériels H.265/H.264, analyse de qualité (VMAF), écriture dans le dossier de sortie et espace libre, et performances d'encodage (débit du décodeur et de l'encodeur matériels). Les méthodes d'encodage inutilisables sur ce Mac sont bloquées dans les options, et les réglages recommandés sont ajustés en conséquence.

- **Dossier de sortie** : si le dossier de sortie se trouve sur un disque externe ou un NAS, ou dans le dossier Documents, Bureau ou Téléchargements, la vérification automatique au lancement n'y touche pas, pour qu'aucune demande d'autorisation n'apparaisse dès le lancement. Ces dossiers sont vérifiés quand vous relancez la vérification ou ajoutez à la file. Si le disque n'est pas connecté, elle indique « Le disque n'est pas connecté ».
- **Notifications de fin** : elles s'activent et se désactivent dans Réglages Système de macOS > Notifications > Dadumi. L'app ne peut pas savoir si elles sont activées, elle vous indique donc où aller.

### 7. Autorisations macOS

- **La seule autorisation nécessaire est l'accès aux fichiers et dossiers** : les dossiers Bureau, Documents et Téléchargements, les cartes SD et disques externes (volumes amovibles) et les NAS (volumes réseau). Dadumi n'utilise pas les autorisations Accès complet au disque, Photos, appareil photo, micro, enregistrement de l'écran ni réseau local.
- **Des demandes qui expliquent pourquoi** : quand macOS demande l'accès, il indique pourquoi Dadumi en a besoin (pour ouvrir les vidéos et la musique que vous ajoutez, et enregistrer les résultats dans le dossier de sortie que vous choisissez), en 16 langues.
- **Corriger tout de suite** : quand une opération échoue parce que l'accès a été bloqué, le bandeau d'erreur, la file d'encodage et la vérification du système indiquent où l'autoriser, avec un bouton **« Ouvrir les réglages »** qui ouvre Réglages Système > Confidentialité et sécurité > Fichiers et dossiers.
- **Conservées lors des mises à jour** : chaque version est signée avec le même Developer ID, donc installer une nouvelle version par-dessus l'ancienne conserve les autorisations accordées.

---

## Langue

L'interface est disponible en 16 langues : 한국어 (par défaut) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- Au départ, Dadumi suit la **langue de macOS** (la première langue dans Réglages Système > Général > Langue et région). Si cette langue n'est pas prise en charge, il utilise l'anglais.
- Pour la changer, choisissez une langue dans le **menu des langues de la barre supérieure**, ou dans **Présentation > Langue (Language)** dans la barre des menus. Le changement est immédiat (menus de l'app compris) et mémorisé pour la fois suivante. Choisissez **Automatique (langue du système)** pour suivre à nouveau la langue de macOS.
- Les éléments dessinés par macOS lui-même, comme les boutons des zones de dialogue Ouvrir et Enregistrer, suivent la langue de macOS. Les raisons affichées dans les demandes d'accès aux dossiers et disques de macOS sont aussi fournies dans les 16 langues, et apparaissent donc dans la langue de macOS.
- Les notes et messages d'erreur des tâches déjà présentes dans la file restent dans la langue dans laquelle elles ont été créées.
- Les traductions se trouvent dans `app/src/locales/<language>/*.json` ; le coréen (`ko`) est la source. Les traductions autres que le coréen n'ont pas encore été relues par des locuteurs natifs. Si vous modifiez un texte, toutes les langues doivent avoir les mêmes clés ; le test du catalogue dans `npx vitest run` détecte les clés et paramètres manquants.

---

## Raccourcis clavier

| Touche | Action |
|---|---|
| `Space` | Lecture / Pause (aussi avec les boutons ⏮ ▶ ⏭ sous l'aperçu) |
| Appuyer et faire glisser à gauche/droite sur la timeline | Déplacer la tête de lecture (n'importe où sur la règle temporelle, la piste vidéo ou la piste musicale). S'aimante aux limites, au début, à la fin et aux repères I/O |
| Faire glisser avec `⌥` / avec `⌘` | Déplacement fin à 1/10 de la vitesse / sans aimantation |
| Balayer à deux doigts à gauche/droite sur le trackpad | Déplacer légèrement la tête de lecture (avec `⌥` : plus finement) |
| Survoler la timeline | Voir la scène (vignette) et le temps à cet endroit |
| `←` / `→` | Avancer d'une image (à la fréquence de la source ; avec `Shift` : 5 secondes) |
| `Home` / `End` | Aller au début / à la fin |
| `B` | Scinder à la tête de lecture |
| `Delete` | Supprimer les segments sélectionnés (la suite se décale) |
| `I` / `O` | Début / fin de plage |
| `Esc` | Désélectionner |
| `⌘Z` / `⇧⌘Z` | Annuler / Rétablir |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Nouveau projet / Ouvrir / Enregistrer / Enregistrer sous |
| `⇧⌘I` / `⇧⌘M` | Ajouter une vidéo / Ajouter de la musique |
| `⌘E` | Ajouter à la file (selon le mode de sortie) |
| `⌘/` | Raccourcis et mode d'emploi |

Les raccourcis fonctionnent aussi quand une source de saisie coréenne (ou autre) est active, car ils se basent sur les touches physiques.

---

## Déroulement

1. Cliquez sur **Ajouter des fichiers** ou faites glisser des fichiers vidéo sur la fenêtre → ils sont assemblés dans l'ordre sur la timeline
2. Coupez les parties inutiles avec `B` et appuyez sur `Delete` (ou marquez une plage avec `I`/`O` et coupez la plage)
3. Avec plusieurs clips, choisissez le **mode de sortie** — Tout en un (une seule vidéo) / Un par clip (une vidéo par clip)
4. **Ajouter de la musique** → elle couvre automatiquement la durée de la vidéo et est coupée à la fin (en aléatoire ou avec un morceau de départ si vous le souhaitez)
5. Vérifiez le style de couleur — choisissez-en un dans **Comparer les styles de couleur…** et appliquez-le à tout (avec Un par clip, vous pouvez aussi le définir par clip)
6. **Ajouter à la file** (`⌘E`) → appuyez sur **Lancer l'encodage** dans la file d'encodage, suivez la progression, recevez une notification à la fin

Formats acceptés : vidéo `mp4 mov m4v mkv avi mts m2ts`, musique `mp3 wav m4a aac flac ogg aif aiff`.

---

## Configuration requise

- **Mac avec puce Apple Silicon** (arm64)
- **macOS 13 (Ventura) ou ultérieur** — pour les versions qui incluent le ffmpeg LGPL de distribution ([docs/runtime-deps.md](docs/runtime-deps.md)). Une version de développement locale (qui copie le ffmpeg de Homebrew) ne fonctionne que sur la version de macOS du Mac sur lequel elle a été compilée, ou une version ultérieure.
- Rien d'autre à installer. ffmpeg et ffprobe sont inclus dans l'app.

## Installation et premier lancement

1. Téléchargez `Dadumi_<version>_aarch64.dmg` depuis [Releases](https://github.com/pathcosmos/dadumi/releases), ouvrez-le et faites glisser Dadumi dans `Applications`. L'app est signée avec un Developer ID et notarisée par Apple : au premier lancement, macOS demande seulement une fois de confirmer l'ouverture d'une app téléchargée depuis Internet.
2. Au premier lancement, la vérification du système s'ouvre et mesure la vitesse d'encodage matériel pendant environ 20 secondes (elle n'écrit que dans le dossier temporaire).
3. **Autoriser l'accès aux fichiers et dossiers** : macOS pose la question la première fois que Dadumi ouvre le dossier Bureau, Documents ou Téléchargements, une carte SD ou un disque externe (volume amovible), ou un NAS (volume réseau). Cliquez sur Autoriser. Les mises à jour conservent ces autorisations.
   - Si vous avez cliqué sur Refuser, activez l'accès dans **Réglages Système > Confidentialité et sécurité > Fichiers et dossiers > Dadumi**. Quand une opération échoue parce que l'accès a été bloqué, un bouton « Ouvrir les réglages » apparaît à côté de l'erreur.
   - Dadumi n'utilise pas Accès complet au disque, Photos, l'appareil photo, le micro ni l'enregistrement de l'écran.
   - Lancez la première tâche depuis une carte SD ou un NAS avec l'écran déverrouillé ; personne ne peut répondre à la demande d'autorisation sur un écran verrouillé.
4. Les **notifications de fin** s'activent et se désactivent dans Réglages Système de macOS > Notifications > Dadumi.
5. **Mises à jour** : quand une nouvelle version sort, Dadumi affiche un avis en haut au centre de la fenêtre au lancement. Les mises à jour s'installent depuis le menu : dans **Mise à jour > Rechercher des mises à jour…** (ou **Mise à jour > Installer Dadumi 0.x…** une fois une nouvelle version trouvée), cliquez sur **Mettre à jour maintenant** : il la télécharge, se remplace et redémarre (votre travail en cours et la file d'attente sont conservés). Rien n'est téléchargé ni installé automatiquement, et pendant un encodage vous pourrez mettre à jour une fois celui-ci terminé. Les versions 0.1.2 et antérieures n'ont pas cette fonction : remplacez-les une fois avec le dmg.

## Compilation

Outils de développement : Node.js + pnpm, Rust, Python 3. Une version de développement locale nécessite aussi le `ffmpeg` de Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` copie le ffmpeg de Homebrew et les bibliothèques dont il a besoin dans `src-tauri/resources` avec `scripts/bundle-ffmpeg.py`, puis compile l'app (développement local, GPL). Résultat : `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Signature fixe (recommandée)** : une version compilée sans certificat reçoit une signature ad hoc, et macOS peut alors traiter chaque compilation comme une app différente.
Si votre trousseau contient un certificat de signature de code, passez son SHA-1 (ou son nom) dans `APPLE_SIGNING_IDENTITY` lors de la compilation.
L'app (`tauri build`) ainsi que le ffmpeg et les bibliothèques inclus (`bundle-ffmpeg.py`) sont signés avec le même certificat, et l'exigence désignée (designated requirement) de l'app
devient « identifiant de bundle + nom du certificat » : une app recompilée est reconnue comme la même app.

1. Créer un certificat (une fois) : dans Xcode > Settings > Accounts, connectez-vous avec votre identifiant Apple → choisissez l'équipe → Manage Certificates… → + → Apple Development. Un identifiant Apple gratuit suffit.
2. Trouver le SHA-1 : la valeur de 40 caractères sur la ligne `Apple Development: <name> (<ID>)` de la commande ci-dessous. Si deux certificats portent le même nom, utilisez le SHA-1 plutôt que le nom.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Les versions de distribution fonctionnent de la même façon (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Un certificat Apple Development sert au développement sur votre propre Mac. Pour distribuer à d'autres personnes, il faut un certificat Developer ID et la notarisation ([docs/distribution.md](docs/distribution.md)).
Vérification : `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` doit afficher `Authority=Apple Development: …` et un `TeamIdentifier`.

**Version de distribution (macOS 13 ou ultérieur, ffmpeg LGPL)** : compile l'app et le dmg pour une release GitHub en une seule commande.

```bash
pnpm build:release
```

Ce que fait `scripts/build-release.py` :
- Télécharge le ffmpeg LGPL depuis la release [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), le vérifie avec son `.sha256` et l'ajoute. Le fichier provient du workflow GitHub Actions « Build ffmpeg » (ou de `scripts/build-ffmpeg.sh`). Pour utiliser un fichier que vous avez déjà, passez `--prebuilt <tar.gz>`.
- Compile l'app et le dmg dans `app/src-tauri/target/dist/release/bundle/`, à l'écart des versions de développement. Il n'écrase pas une version de développement en cours d'exécution, et remet en place le ffmpeg de développement (`src-tauri/resources`) une fois terminé.
- Vérifie que la signature du bundle est intacte, que ffmpeg est sous LGPL et n'utilise que des bibliothèques système, que la version minimale de macOS est 13 et que les licences sont incluses. Si une vérification échoue, il liste les problèmes et s'arrête avec une erreur.

Sans certificat, tout le bundle reçoit une signature ad hoc (`signingIdentity: "-"` dans `tauri.conf.json`). Comme il n'est pas notarisé, les personnes qui le téléchargent doivent cliquer une fois sur **Réglages Système > Confidentialité et sécurité > Ouvrir quand même**.

**Signature Developer ID et notarisation (après adhésion à l'Apple Developer Program, recommandé)** : produit un dmg qui s'ouvre sans avertissement.

1. Certificat (une fois) : Xcode > Settings > Accounts > sélectionnez l'équipe > Manage Certificates… > + > **Developer ID Application**. Seul l'Account Holder peut le créer.
2. Compte de notarisation (une fois) : créez un mot de passe pour app sur appleid.apple.com > Sign-In and Security > App-Specific Passwords, puis enregistrez-le dans le trousseau (la commande demande le mot de passe). Votre Team ID se trouve sous developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Compilez en passant le SHA-1 du certificat `Developer ID Application: …` :

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

L'app et le ffmpeg inclus sont signés avec le runtime renforcé (hardened runtime) et un horodatage sécurisé (tous deux requis pour la notarisation), et le profil de notarisation est vérifié avant le début de la compilation. Si les vérifications passent, le dmg est signé, soumis à la notarisation (généralement quelques minutes), agrafé (stapled) et vérifié avec Gatekeeper pour « Notarized Developer ID ». Si Apple le refuse, le script affiche le journal d'Apple et s'arrête. Utilisez `--notary-profile` pour un autre nom de profil, ou `--no-notarize` pour tester uniquement la signature.
Ne distribuez pas une app compilée avec `pnpm build:app` (développement local, GPL).

**Fichiers de mise à jour automatique** : lors de la notarisation, le script crée aussi `Dadumi_<version>_aarch64.app.tar.gz`, `.sig` et `latest.json` dans `release/bundle/updater/` (l'app est notarisée et agrafée à part, puis archivée et signée). Les copies installées lisent `latest.json` dans la dernière version publiée sur GitHub : envoyez donc ces trois fichiers avec le dmg. La clé de signature des mises à jour est distincte des certificats Apple : créez-la une fois (ci-dessous) et placez le contenu du fichier `.pub` dans `plugins.updater.pubkey` de `tauri.conf.json`. **Si vous perdez la clé, vous ne pourrez plus envoyer de mises à jour aux copies installées** : sauvegardez-la. Chemin de la clé : `--updater-key` ; mot de passe : `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ou l'élément de trousseau `dadumi-updater` ; pour ne pas créer ces fichiers : `--no-updater` ([docs/distribution.md](docs/distribution.md), section 10, en coréen).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

La version LGPL ne contient ni x264 ni x265 : le mode « Logiciel 2 passes » est donc masqué. Le mode par défaut (qualité auto en HEVC matériel) n'est pas concerné.

Lancer en mode développement :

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

Les tests qui encodent de vraies vidéos (`src/core/e2e*.test.ts`) ne s'exécutent que si vous indiquez le chemin d'une vidéo d'exemple dans une variable d'environnement.

## Structure

```
app/
  src/core/         logique principale : montage, placement de la musique, correction colorimétrique, construction des commandes, file, réglage de la qualité (avec tests)
  src/components/   composants d'interface (éditeur de timeline, réglages de sortie, file, comparaison des couleurs, vérification du système)
  src/i18n/         configuration d'i18next, choix de la langue et test du catalogue
  src/locales/      textes de l'interface par langue (ko = source ; native.json est utilisé côté Rust)
  src-tauri/        backend Rust (exécution de ffmpeg et progression, fichiers, menus, gestion de la fermeture)
  scripts/          scripts d'intégration de ffmpeg
docs/               plans de conception et d'amélioration, vérifications de distribution et de publication, dépendances d'exécution (en coréen)
```

Construit avec [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite et [i18next](https://www.i18next.com) ; traitement vidéo par [FFmpeg](https://ffmpeg.org).

## Documents (en coréen)

- [docs/agents.en.md](docs/agents.en.md) (anglais) — utiliser Dadumi depuis des agents d'IA (Claude, Codex, …) : connecter le serveur MCP, transmettre des fichiers avec `open`, le format du fichier de projet (.dadumi) et son [schéma JSON](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — poursuivre le développement sur un autre Mac : outils, compilation, tests, modes de mesure et de test
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — mesures et résultats des performances d'encodage, objectifs des prochains travaux (section 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — plan d'amélioration et résultats
- [docs/distribution.md](docs/distribution.md) — distribution via les releases GitHub et l'App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — composants nécessaires à l'exécution et mode de fourniture de ffmpeg
- [docs/publish-check.md](docs/publish-check.md) — vérifications avant la publication, recherches sur le nom et la marque

## Modifications

Fonctionnalités visibles par l'utilisateur, par date (les plus récentes d'abord). L'historique complet se trouve dans le [README coréen](README.md#변경-이력).

### 2026-11-30
- **Aide aux autorisations lors de la première installation** : quand macOS demande l'accès à un dossier ou à un disque, il indique désormais pourquoi, en 16 langues (Info.plist et `InfoPlist.strings`). Quand l'accès est bloqué, les erreurs, la file et la vérification du système indiquent où l'autoriser, avec un bouton « Ouvrir les réglages ». La vérification automatique au lancement ne touche plus un dossier de sortie situé sur un disque externe, un NAS ou dans le dossier Documents, pour qu'aucune demande n'apparaisse dès le lancement. Les sources bloquées par macOS ne sont plus affichées comme « original introuvable », un dossier de sortie sur un disque débranché indique désormais « Le disque n'est pas connecté » au lieu de « autorisation refusée », et la ligne des notifications de la vérification du système, qui affichait toujours « Autorisées », renvoie maintenant aux Réglages Système.
- **Versions de distribution** : `pnpm build:release` compile avec le ffmpeg LGPL, vérifie la signature, les licences et la version minimale de macOS, et effectue la notarisation si un certificat Developer ID est fourni. Première version : [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Vérification des fichiers de projet** : l'expression de la fréquence d'images, les réglages et les chemins des sources des fichiers de projet sont vérifiés, pour qu'un fichier forgé ne puisse pas ajouter de filtres ffmpeg.
- **Écouter les morceaux depuis la liste de musiques** ([#8](https://github.com/pathcosmos/dadumi/pull/8)) : un bouton ▶/■ sur chaque morceau joue ce seul morceau, un à la fois.
  - Sous le morceau en cours, une barre de progression en forme d'onde et le temps ; cliquez sur la barre pour y sauter.
  - Le morceau coupé à la fin de la vidéo reçoit « Écouter la coupe », qui joue les 10 secondes précédant la coupe avec le même fondu de fermeture qu'à l'encodage et s'arrête à la coupe, marquée par une ligne orange sur la barre.
  - Lecture à la sonie égalisée quand « Égaliser la sonie des morceaux » est activé (tous les morceaux sont abaissés dans la même proportion si l'un d'eux devait dépasser 100 %), et la liste et l'aperçu principal s'arrêtent mutuellement pour ne jamais jouer ensemble.
  - Nouveaux textes dans les 16 langues.
- **Pellicule** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)) : les segments de la piste vidéo affichent des images des scènes, et survoler la timeline ou y faire glisser le pointeur affiche la scène et le temps à cet endroit.
  - Une seule passe de ffmpeg lit uniquement les images clés (décodage matériel, faible priorité) et écrit une image toutes les 2 secondes, mise en cache par fichier (chemin, taille, date de modification). Les ensembles inutilisés depuis 60 jours et tout ce qui dépasse 1 Go sont supprimés au démarrage.
  - Pendant la création des images, celles déjà prêtes apparaissent toutes les 1.5 seconde. Une source de 30 minutes sur carte SD prend plus de 20 minutes à terminer, et auparavant rien ne s'affichait avant la fin.
  - **Parties utilisées d'abord** : les images étaient encore créées depuis le début du fichier, donc si la timeline utilisait une partie tardive (par exemple la 24e minute), ses images arrivaient après plus de 20 minutes et le segment restait un vide sombre jusque-là. Désormais, les parties utilisées (5 secondes autour de chaque segment) reçoivent d'abord environ 40 images par fichier en sautant directement à ces instants (environ 0.6 s chacune), et le remplissage dans l'ordre démarre une fois cette étape terminée pour tous les fichiers. Avec trois sources 4K de 30 minutes sur carte SD, les parties utilisées ont été remplies en 15 à 25 secondes par fichier, les trois en moins d'une minute (auparavant : plus de 25 minutes par fichier). Comme les deux étapes lisant la même source en même temps se ralentissent l'une l'autre sur une carte SD, elles s'exécutent l'une après l'autre.
  - Les endroits qui n'ont pas encore d'image gardent la barre de couleur du clip au lieu d'un vide sombre.
  - Quitter l'app arrête aussi le ffmpeg qui crée les images.
- **Éviter les mises à l'échelle inutiles** ([#6](https://github.com/pathcosmos/dadumi/pull/6)) : un clip qui correspond déjà à la sortie (taille, plage limitée, pixels carrés, sans rotation) est encodé sans scale/pad. Tout ce qui est inconnu conserve la chaîne complète ; les valeurs sont enregistrées dans les fichiers de projet (et relues quand un fichier est reconnecté). Les encodages de test de la vérification de qualité utilisent le même filtre.
- **Langue au premier lancement** ([#7](https://github.com/pathcosmos/dadumi/pull/7)) : le premier écran et la vérification du système ne s'affichent plus brièvement en coréen ; sans choix enregistré, l'app démarre dans la langue de macOS (en anglais si elle n'est pas prise en charge).
- **Signature fixe pour les versions de développement** : quand `APPLE_SIGNING_IDENTITY` est défini, le ffmpeg, le ffprobe et les bibliothèques inclus sont signés avec le même certificat que l'app, et macOS considère donc une recompilation comme la même app (voir [Compilation](#compilation)).
- **Plus de fichiers résiduels dans les dossiers de sortie sur NAS** : la vérification d'écriture du dossier de sortie ne laisse plus de fichiers `._.dadumi-check-…` sur les volumes SMB.

### 2026-11-29
- **Glisser la tête de lecture** : lors de grands déplacements, l'image clé la plus proche s'affiche d'abord pour que même les sources 4K suivent immédiatement, et l'arrêt ou le relâchement se cale sur l'image exacte. Elle s'aimante aux limites, au début, à la fin et aux repères I/O (`⌘` : désactivé), `⌥` donne un déplacement fin à 1/10 de la vitesse, et un balayage sur le trackpad la déplace légèrement. Une flèche avance d'une image à la fréquence de la source.
- **Musique dans l'aperçu** : quand de la musique est ajoutée, la lecture joue la musique définie au lieu du son d'origine (ou mixée avec lui s'il est conservé), aux mêmes positions, niveaux et fondus qu'à l'encodage.
- **Langues** : l'interface est disponible en 16 langues, suit la langue de macOS par défaut et peut être changée dans la barre supérieure ou via Présentation > Langue (Language).
- **Mode de sortie** : chaque projet choisit « Tout en un / Un par clip », et « Ajouter à la file » le respecte.
- **Styles de couleur** : les styles par clip ne se choisissent qu'avec « Un par clip ». Tout en un utilise un seul style, avec seulement « Aucune correction » par clip.
- **Provenance des tâches de la file** : chaque tâche indique le projet et le mode dont elle vient, et pour Un par clip, de quel clip il s'agit.
- **Musique en aléatoire** : les morceaux sont mélangés de sorte que le même morceau ne soit jamais joué deux fois de suite ; « Remélanger » crée un nouvel ordre. Avec Un par clip, chaque vidéo reçoit un ordre différent.
- **Morceau de départ** : choisissez le morceau joué au tout début, dans l'ordre de la liste ou en aléatoire.
- **Choix de la vitesse pour les longues tâches** : les tâches de 5 minutes ou plus mesurent la vitesse de l'encodage scindé sur la source réelle (estimation à ±5 % près pour une tâche de 30 minutes sur un Mac mini M6).
- **Progression de l'ajout à la file** : après « Ajouter à la file » (⌘E), l'app affiche chaque étape jusqu'à la mise en file de la tâche (tests de vitesse, vérifications de décodage/lecture/écriture, attente du test de performance de l'appareil) avec le temps écoulé, la progression et le temps restant, puis confirme « ✓ Ajouté à la file ». Le bouton est verrouillé pendant l'ajout, et « Annuler » arrête immédiatement une mesure.
- **Barre inférieure de l'onglet de la file d'encodage** : affiche « ▶ Lancer l'encodage / ⏸ Pause » et « Effacer les tâches terminées » au lieu de « Ajouter à la file ». L'annulation et le retrait de chaque tâche restent dans la liste.

## Licence et mentions

- Le code de Dadumi est sous [licence MIT](LICENSE).
- Le FFmpeg inclus dans l'app s'exécute comme un programme séparé. Les versions de distribution utilisent un ffmpeg **LGPL** et incluent le texte de la licence et les informations de compilation (`Contents/Resources/licenses/`). Le ffmpeg de Homebrew des versions de développement locales est sous **GPLv3** avec x264 et x265, et n'est donc pas utilisé pour la distribution.
- Dadumi n'est pas affilié à Blackmagic Design ni à DaVinci Resolve.

## Nom

« Dadumi » (다듬이) désigne un outil coréen traditionnel servant à battre le tissu pour le lisser, et le mot vient de « 다듬다 » (tailler, peaufiner). L'app porte ce nom d'après ce qu'elle fait : couper et assembler des vidéos enregistrées et les peaufiner pour n'en faire qu'une. Son nom de développement initial était MiniCut (changé car des apps et des projets portant ce nom existent ; voir [docs/publish-check.md](docs/publish-check.md), section 6).
