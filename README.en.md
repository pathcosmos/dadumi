<p align="center"><img src="docs/images/logo.png" width="128" alt="Dadumi icon"></p>

# Dadumi (다듬이)

**English** · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · [Bahasa Indonesia](README.id.md)

> **Cut. Refine. Create.** — a lightweight macOS video editor for cutting, refining and finishing · by pathcosmos

**Join several videos, cut out what you don't need, lay music over them instead of the original sound, match colors automatically and encode — all on one screen, in a lightweight macOS video editor.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=download&style=for-the-badge" alt="Download the latest version"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Download the latest version (.dmg)</a></b><br>Apple Silicon Mac · macOS 13 or later · signed with Developer ID and notarized by Apple · free (MIT)</p>

On the release page, download `Dadumi_<version>_aarch64.dmg` under **Assets**. ffmpeg is included in the app, so there's nothing else to install. For installing and the permissions asked on first launch, see [Install and first launch](#install-and-first-launch).

Dadumi was made for the repetitive job of turning "many recorded files → one video ready to upload", such as travel or driving footage. The steps you would repeat every time in a heavy editor — making a compound clip, cutting, deleting the voice track, joining music and fitting it to the video's length, auto color correction, adding to the render queue — come down to a few clicks.

![Dadumi main window](docs/images/main.jpg)

> Left: output mode, clip list (including compounds) and music list · Center: color-corrected preview and a single timeline (video and music tracks) · Right: output settings and encoding queue
>
> The screenshots show the Korean UI. The app can be shown in 16 languages — see [Language](#language).

---

## At a glance

| What you used to do (in a typical editor) | In Dadumi |
|---|---|
| Put files on the timeline and group them into a compound clip | Drop files in and they're joined in order; "Compound Everything" makes them one clip |
| Cut with the blade, delete, then close the gap | Cut with `B` and press `Delete` — the following piece moves up automatically |
| Group into a compound again | Run "Make Compound" again and split pieces are joined |
| Delete the original voice track | By default the original sound is removed and only music is used. You can also keep the original sound and mix it with the music (with volume control) |
| Join songs and trim them to the video's length | Music fills the video in list order or shuffled (repeating if needed) and is cut at the end of the video; pick a start song; fade in and out |
| Click the "Auto" color correction button | One fixed correction per clip (file or compound), 6 styles |
| Export each file separately | Output mode "One per clip" — one video per clip with the same music and settings |
| Add to the render queue and encode | Add to Queue → hardware encoding, quality tuned automatically for each video |

---

## Features

### 1. Editing — a single timeline

- Video files you add are joined in order into one timeline. Change the clip order with ↑ ↓ in the list.
- **Blade (`B`)**: splits the piece at the playhead.
- **Ripple delete (`Delete`)**: deleting the selected piece pulls the following pieces forward so they play right after.
- **Cut a range (`I` / `O`)**: mark a start and an end and delete just that range in one go.
- **Trim pieces**: drag either end of a piece to change its length.
- **Filmstrip**: each piece on the video track shows small pictures of its scenes (the thin strip on top keeps the file's color). Hover over the timeline to see the scene and time at that spot just above it; it also shows while you drag, so you see where you are before the 4K source catches up. Pictures are made in the background in two steps when you add a file. First the **parts the timeline uses** (plus 5 seconds around each piece) get about 40 pictures per file by jumping straight to those times (15–25 seconds per file even for a 30-minute 4K source on an SD card). When every file has done that, the whole file is read in order for one picture every 2 seconds (only keyframes are read: about 1 second per minute of 4K on the internal SSD, over 20 minutes for a 30-minute SD-card source). Pictures show as soon as they are made, and spots without one yet keep the plain clip-color bar. If you stretch a piece into a part without pictures, that part is made first again. Finished pictures are kept in the app's cache folder (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) so they show at once next time. Ones unused for 60 days, and anything over 1 GB, are removed when the app starts.
- **Preview copies (automatic)**: for large sources such as 4K, and for files the editor can't play directly (mkv, mts, avi and so on), a small copy (540p HEVC, about 1.4 GB per hour) is made in the background, one file at a time. While you drag the playhead, the copy is shown over the source so the picture follows right away (exact seek on a 4K60 source about 56 ms, on the copy 1–3 ms), and the source comes back when you let go. Playback and the paused picture stay at source quality. Files that can't play directly are played from the copy (progress shows in the preview while it's being made). Copies are made in hardware with almost no CPU (about 3× real time for 4K60) and pause while encoding or analysis runs. They're kept in the app's cache folder (`~/Library/Caches/com.pathcosmos.dadumi/proxies`); ones unused for 30 days, and anything over 20 GB, are removed. There's nothing to manage.
- **Compound clip**: groups the chosen pieces (even across several files) or the whole timeline into one clip. It shows as one row in the list on the left and is moved, removed and color-corrected as one unit. Splitting and deleting inside it still work, and running "Make Compound" again joins split pieces. It's a final merge for encoding, so it **can't be ungrouped** (only a compound you just made can be undone); Dadumi explains what will change and asks you to confirm first.
- **Output mode**: with two or more clips, choose above the list on the left between **Join into one** (the whole timeline as one video) and **One per clip** (one video per clip with the same music and settings). It's saved in the project file, and "Add to Queue" creates jobs this way. Each queue job shows which project it came from and how (for One per clip, which clip it is).
- Click a piece to select it, `Shift`/`⌘`-click to select several, right-click for a menu.
- Undo / Redo (`⌘Z` / `⇧⌘Z`).

![Timeline filmstrip and position preview](docs/images/timeline-preview.jpg)

> Each piece on the video track shows a filmstrip of the scenes at that spot (file color band on top, the selected compound outlined in white), with the music track and its waveform below. The scene and time (0:55.21) under the mouse pointer appear right above the timeline

### 2. Music — replace or mix the original sound, fitted to length

![Music panel and timeline](docs/images/music.jpg)

> Shuffle with a start song (song 1), the actual play order (1 → 2), per-song loudness matching (LUFS), the note that song 2 is cut at 4:09 and song 3 isn't used, and the music track with waveforms on the timeline

- By default the video's original sound is removed and only music is added. Turn on **Keep original video sound** to keep the original sound and mix it with the music; set the volume of each from 0–200% (double-click a slider for 100%). You can also keep only the original sound without music. Parts from source files without sound are filled with silence.
- Songs are joined in list order, and if the music is shorter than the video it **repeats from the first song to fill it** (can be turned off).
- **Shuffle**: with two or more songs, choose "List order / Shuffle". Shuffle mixes all songs once per round, so every other song plays once before a song comes back, and the same song never plays twice in a row (with one song, that song repeats). The shuffled order is saved in the project, so the timeline, the information and the encoded result agree, and the music panel shows the actual play order. "Reshuffle" makes a new order. With the output mode "One per clip", each video gets a different order. Cutting to the video's length works the same way as list order.
- **Start song**: the "Start" button on each song picks the song that plays at the very beginning. Whether in list order or shuffled, the video starts with that song and the rest of the first round is filled with the other songs (the start song doesn't come back right away). From the next round on, the start song repeats like any other.
- Music is cut where the video ends. The start gets a **fade-in** and the end a **fade-out**, each with its own length in seconds (default fade-in 0 s · fade-out 3 s). Fade ranges are shown darker on the timeline's music track.
- Turn on **Match loudness of each song** to measure each song's loudness and bring them all to -16 LUFS. The list shows how much each song is raised or lowered, and loud peaks in raised songs are limited so they don't clip (up to +15 dB).
- If the music is longer than the video, the music panel tells you **which song is cut at what time** and which songs aren't used (each song is marked "Cut at …" or "Not used"). If it's shorter, it tells you how many rounds it repeats, or, with repeat turned off, how many seconds of silence are left at the end.
- The music track below the timeline shows how far each song runs and its **waveform (loudness)**. A song that gets cut has an orange line at its right end. Waveforms take a few seconds to make the first time and are then saved.
- When you add music, **preview playback plays it too**: the songs laid on the timeline's music track play at their places, with the same fades, music volume and per-song loudness matching as the encode. If the original sound is removed you hear only the music; if it's kept you hear both mixed. Without music you hear the original sound. (Settings above 100% are scaled down together in the preview so the balance stays the same; peak limiting is only in the encoded result.)
- **Listen to songs from the music list**: the ▶ button on each song plays just that song from the start. Only one song plays at a time (clicking another stops the first), and clicking again (■) stops it. The button is off for songs whose file is missing.
  - **Progress bar**: below the playing song you see its whole waveform, the part already played and the time (`0:14 / 2:30`). Click the bar to jump there.
  - **Hear the cut**: the song that gets cut when the video ends has a "Hear the cut at 0:30" button. It plays from 10 seconds before the cut (or from the start of the fade-out if that is longer), fading the same way as the encode, and stops at the cut. The bar marks the cut with an orange line and darkens what comes after. This lets you check right away that the last song doesn't end awkwardly.
  - **Matched loudness**: with "Match loudness of each song" on, each song plays at its matched level. A player can't go above 100%, so if any song needs raising, all songs are lowered by the same ratio and the differences between songs stay as in the encode.
  - **Separate from the preview**: listening in the list pauses the main preview, and playing the preview stops the list, so the two never overlap.

![Listening to a song in the music list](docs/images/music-listen.jpg)

> Hearing where song 2 is cut: the Stop button and the waveform progress bar (white line = position 4:02, orange line = 4:09 where the video's end cuts it, dimmed after that)

### 3. Color — automatic correction analyzed per clip

![Color style comparison](docs/images/color-compare.jpg)

> A driving scene with blue sky compared between the original and the 6 styles, rendered with the exact encoding filters. "Suggested" picked Clear Day for this file. Since the output mode is "One per clip", you can choose what it applies to (this file only / everything)

- When you add a file, Dadumi measures the brightness range, average brightness and saturation at several points and builds a **fixed correction** (contrast, brightness, saturation) for that file. It doesn't flicker from scene to scene, and it has limits against over-correction. **A compound clip uses one correction that weighs its files' measurements by how long each is used.**
- **6 styles**: Suggested (auto) · Natural · Standard · Vivid · Clear Day · Night. "Suggested" picks Night for dark clips (it doesn't raise brightness, which keeps noise down), Clear Day when blue sky is clearly visible in the upper part of the frame, and Standard for the rest.
- **Clear Day**: raises the saturation of blues and sky blues and darkens slightly, making the sky deep and rich and other colors a little livelier. It processes only the chroma planes, so it's almost as fast as Standard.
- **Compare Color Styles window**: renders the current frame in each style with the same filters as the encoder and shows them side by side. With "One per clip" you choose what it applies to: this file (compound) only / the clips of the selected pieces / everything. With "Join into one" it applies to everything (the project setting).
- **Per-clip styles**: when the output mode is "One per clip", you can set a style for each clip (file or compound) in the list on the left or use the suggestion. With "Join into one", one style is used so the result's look doesn't mix, and per clip you can only choose "No correction" (styles set per clip earlier are shown in the list and can be cleared).
- Strength (0–100%), "Preview correction" in the player, and external 3D LUTs (`.cube`) are also supported.

### 4. Encoding — hardware acceleration and automatic quality

![Encoding queue](docs/images/queue.jpg)

> Three jobs added with "One per clip": each job shows where it came from (project · One per clip n/3 · clip), progress, time left, estimated size, whether it is split for parallel encoding, and the auto quality result (VMAF 93.9, target met)

- **By default the output has the same resolution and frame rate as the source** (fractional rates such as 60000/1001 are kept as is). You can change to 4K, 1080p, 720p or another frame rate if needed.
- **Auto quality (default)**: uses the Apple Silicon hardware HEVC (10-bit) encoder. When a job starts, Dadumi test-encodes a few parts of the video and finds settings that reach the target quality using the **VMAF quality score**. Quality levels: Balanced (VMAF 93, average cap 60 Mbps) / High quality (VMAF 96, cap 90 Mbps).
- Other modes: **Fixed bitrate** (H.265/H.264, hardware/software) and **Software 2-pass (x265)**.
- **Encoding queue**: stack up several jobs and they're processed in turn **once you press "Start Encoding"** (adding a job doesn't start it, and the queue stops again when everything is done). When jobs are waiting to start, the tab shows "N waiting". Progress, time left, estimated file size, pause, cancel, a notification when done, Show in Finder. The queue is restored when you reopen the app.
- **Hardware acceleration**: source decoding also runs in hardware (VideoToolbox), and the hardware encoder runs in its speed-priority mode (measured on M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Skip scaling that isn't needed**: when a file is added, its color range (limited/full), pixel aspect ratio and rotation are read. If a clip is already the output size and is confirmed limited range, square pixels and not rotated, it is encoded without scale/pad. If any value is unknown (older project files included), the full chain runs as before. The picture is the same (all 300 frames matched on a 10-bit limited-range output); camera originals are full range, so it doesn't apply to them.
- **Keeps encoding while you're away**: the Mac doesn't go to sleep while encoding (the display may turn off), and the queue moves on to the next job even with the display off.
- **Automatic speed choice**: during the system check, Dadumi measures this Mac's hardware decoder and encoder throughput (about 20 s) and saves it as a device profile. When you add a job, the profile plus a short look at the source (about 2 s) decide how many parts (1–3) the timeline is split into for parallel encoding, and the actual speed of finished jobs is remembered for next time. For jobs of 5 minutes or longer, Dadumi measures the speed of split encoding on the actual source instead of predicting it (about 8 s). Methods with the same quality are used automatically when they are at least 15% faster; methods that change the result (auto quality → fixed bitrate) are offered in a choice dialog when they are noticeably faster.
- **File name rule**: `{name}`, `{project}`, `{file}`, `{date}` (recording date from a file name such as `VID_20261004_…`), `{today}`. If the name is taken, `_2`, `_3`… is added.
- Dadumi looks at this Mac's chip, cores, memory and available encoders and applies **recommended settings** automatically.

![Speed choice dialog](docs/images/speed-plan.jpg)

> When adding to the queue, the estimated time of each method is shown from measurements on this Mac. The fastest method with the same quality is the default, and methods that change the result are marked

### 5. Projects and safeguards

- **Project files (`.dadumi`)**: save the editing state, music and output settings and open them again. Recent projects list. `.minicut` files from the earlier name (MiniCut) still open.
- **Autosave**: even without saving, the last editing state is kept, so you can continue when you reopen the app.
- **Missing sources**: if a source file is gone because an external drive was unplugged or the file was moved, it's marked and "Relink…" lets you point to its new location. A file that macOS blocked is not shown as missing; opening it tells you where to allow access.
- **Project file checks**: opening a project file checks the source paths (absolute paths only), frame rates and output settings, so a project file you got from someone else can't slip other commands into video processing (ffmpeg).
- **Presets**: save output settings and the music list under a name.
- **Output file protection**: while encoding, Dadumi writes to a temporary file (`.part`) and renames it to the final name only on success. Even if the app is force-quit, leftover ffmpeg processes and temporary files are cleaned up. Quitting while encoding asks for confirmation.

### 6. System check

![System check](docs/images/self-check.jpg)

> The release build (v0.1.1, LGPL ffmpeg 9.0.2). The software encoders (x265 · x264) aren't included, so only that method is hidden, and completion notifications are shown as following macOS settings

On first launch (and any time from Help > System Check…), the app actually tests the components it uses: running ffmpeg and ffprobe, hardware H.265/H.264 test encodes, quality analysis (VMAF), writing to the output folder and free space, and encoding performance (hardware decoder and encoder throughput). Encoding methods that can't be used on this Mac are blocked in the options, and the recommended settings are adjusted to match.

- **Output folder**: if the output folder is on an external or NAS drive, or in the Documents, Desktop or Downloads folder, the automatic check at launch leaves it alone so no permission prompt appears right at launch. Such folders are checked when you run the check again or add to the queue. If the drive isn't connected, it says "The drive isn't connected".
- **Completion notifications**: turned on and off in macOS System Settings > Notifications > Dadumi. The app can't tell whether they're on, so it points you there.

### 7. macOS permissions

- **The only permission needed is file and folder access**: the Desktop, Documents and Downloads folders, SD cards and external drives (removable volumes), and NAS (network volumes). Dadumi doesn't use Full Disk Access, Photos, camera, microphone, screen recording or local network permissions.
- **Prompts that say why**: when macOS asks for access, it shows why Dadumi needs it (to open the videos and music you add, and to save results to an output folder you choose), in 16 languages.
- **Fix it right away**: when something fails because access was blocked, the error banner, the encoding queue and the system check show where to allow it and an **"Open Settings"** button, which opens System Settings > Privacy & Security > Files and Folders.
- **Kept across updates**: every version is signed with the same Developer ID, so installing a new version over the old one keeps the permissions you granted.

---

## Language

The UI is available in 16 languages: 한국어 (default) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- At first Dadumi follows the **macOS language** (the first language in System Settings > General > Language & Region). If that language isn't supported, it uses English.
- To change it, pick a language from the **language menu in the top bar**, or from **View > Language** in the menu bar. It changes right away (including the app menus) and is remembered for next time. Choose **Auto (System Language)** to follow the macOS language again.
- Parts drawn by macOS itself, such as the buttons in Open and Save panels, follow the macOS language. The reasons shown in macOS's folder and drive access prompts are included in all 16 languages too, so they appear in the macOS language.
- Notes and error messages of jobs that were already in the queue stay in the language they were created in.
- The translations are in `app/src/locales/<language>/*.json`; Korean (`ko`) is the source. Translations other than Korean haven't been reviewed by native speakers yet. When you change wording, every language must have the same keys; the catalog test in `npx vitest run` catches missing keys and placeholders.

---

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play / Pause (also the ⏮ ▶ ⏭ buttons below the preview) |
| Press and drag left/right on the timeline | Move the playhead (anywhere on the time ruler, video or music track). Snaps to boundaries, start, end and I/O marks |
| Drag with `⌥` / with `⌘` | Fine movement at 1/10 speed / no snapping |
| Two-finger swipe left/right on the trackpad | Nudge the playhead (with `⌥`: finer) |
| Hover over the timeline | See the scene (thumbnail) and time at that spot |
| `←` / `→` | Move one frame (at the source fps; with `Shift`: 5 seconds) |
| `Home` / `End` | Go to start / end |
| `B` | Split at the playhead |
| `Delete` | Delete the selected pieces (what follows moves up) |
| `I` / `O` | Range start / end |
| `Esc` | Deselect |
| `⌘Z` / `⇧⌘Z` | Undo / Redo |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | New project / Open / Save / Save As |
| `⇧⌘I` / `⇧⌘M` | Add video / Add music |
| `⌘E` | Add to queue (using the output mode) |
| `⌘/` | Keyboard shortcuts and usage |

Shortcuts also work with a Korean (or other) input source active, because they follow the physical keys.

---

## Workflow

1. **Add files** or drag video files onto the window → they're joined in order on the timeline
2. Cut unwanted parts with `B` and press `Delete` (or mark a range with `I`/`O` and cut the range)
3. With several clips, choose the **output mode** — Join into one (one video) / One per clip (one video per clip)
4. **Add music** → it automatically fills the video's length and is cut at the end (shuffle or pick a start song if you like)
5. Check the color style — pick one in **Compare Color Styles…** and apply it to everything (with One per clip, you can also set it per clip)
6. **Add to Queue** (`⌘E`) → press **Start Encoding** in the encoding queue, watch the progress, get a notification when it's done

Accepted formats: video `mp4 mov m4v mkv avi mts m2ts`, music `mp3 wav m4a aac flac ogg aif aiff`.

---

## Requirements

- **Apple Silicon Mac** (arm64)
- **macOS 13 (Ventura) or later** — for builds that include the LGPL ffmpeg for distribution ([docs/runtime-deps.md](docs/runtime-deps.md)). A local development build (which copies Homebrew ffmpeg) only runs on the macOS version of the Mac it was built on or later.
- Nothing else to install. ffmpeg and ffprobe are included in the app.

## Install and first launch

1. Download `Dadumi_<version>_aarch64.dmg` from [Releases](https://github.com/pathcosmos/dadumi/releases), open it, and drag Dadumi to `Applications`. The app is signed with Developer ID and notarized by Apple, so the first launch only asks once to confirm an app downloaded from the internet.
2. On first launch the system check opens and measures hardware encoding speed for about 20 seconds (it writes only to the temp folder).
3. **Allow file and folder access**: macOS asks the first time Dadumi opens the Desktop, Documents or Downloads folder, an SD card or external drive (removable volume), or a NAS (network volume). Click Allow. Updates keep these permissions.
   - If you clicked Don't Allow, turn it on in **System Settings > Privacy & Security > Files and Folders > Dadumi**. When something fails because access was blocked, an "Open Settings" button appears next to the error.
   - Dadumi does not use Full Disk Access, Photos, camera, microphone or screen recording.
   - Start the first job from an SD card or NAS with the screen unlocked; nobody can answer the permission prompt on a locked screen.
4. **Completion notifications** are turned on and off in macOS System Settings > Notifications > Dadumi.
5. **Updates**: when a new version is out, Dadumi shows a notice at the top center of the window at launch. You install updates from the menu: in **Update > Check for Updates…** (or **Update > Install Dadumi 0.x…** once a new version was found), click **Update Now** and it downloads the update, replaces itself and restarts (your edits and queue are kept). It never downloads or installs on its own, and while encoding you can update once it finishes. Versions 0.1.2 and earlier don't have this, so replace them once with the dmg.

## Building

Development tools: Node.js + pnpm, Rust, Python 3. A local development build also needs Homebrew `ffmpeg`.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` copies Homebrew ffmpeg and the libraries it needs into `src-tauri/resources` with `scripts/bundle-ffmpeg.py`, then builds the app (local development, GPL). Result: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Fixed signing (recommended)**: a build without a certificate gets an ad-hoc signature, so macOS may treat each build as a different app.
If your keychain has a code signing certificate, pass its SHA-1 (or name) in `APPLE_SIGNING_IDENTITY` when you build.
The app (`tauri build`) and the bundled ffmpeg and libraries (`bundle-ffmpeg.py`) are signed with the same certificate, and the app's designated requirement
becomes "bundle ID + certificate name", so a rebuilt app is recognized as the same app.

1. Make a certificate (once): in Xcode > Settings > Accounts, sign in with your Apple ID → choose the team → Manage Certificates… → + → Apple Development. A free Apple ID works.
2. Find the SHA-1: the 40-character value on the `Apple Development: <name> (<ID>)` line of the command below. If two certificates share a name, use the SHA-1 instead of the name.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Distribution builds work the same way (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
An Apple Development certificate is for development on your own Mac. To distribute to other people you need a Developer ID certificate and notarization ([docs/distribution.md](docs/distribution.md)).
Check: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` should show `Authority=Apple Development: …` and a `TeamIdentifier`.

**Distribution build (macOS 13 or later, LGPL ffmpeg)**: build the app and dmg for a GitHub release with one command.

```bash
pnpm build:release
```

What `scripts/build-release.py` does:
- Downloads the LGPL ffmpeg from the release [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), verifies it with its `.sha256`, and adds it. The file comes from the "Build ffmpeg" GitHub Actions workflow (or `scripts/build-ffmpeg.sh`). To use a file you already have, pass `--prebuilt <tar.gz>`.
- Builds the app and dmg in `app/src-tauri/target/dist/release/bundle/`, apart from dev builds. It does not overwrite a running dev build, and it puts the dev ffmpeg (`src-tauri/resources`) back when it is done.
- Checks that the bundle signature is intact, that ffmpeg is LGPL and uses only system libraries, that the minimum macOS is 13, and that the licenses are included. If any check fails, it lists the problems and exits with an error.

Without a certificate, the whole bundle gets an ad-hoc signature (`signingIdentity: "-"` in `tauri.conf.json`). Because it is not notarized, people who download it must click **System Settings > Privacy & Security > Open Anyway** once.

**Developer ID signing and notarization (after joining the Apple Developer Program, recommended)**: makes a dmg that opens without warnings.

1. Certificate (once): Xcode > Settings > Accounts > select the team > Manage Certificates… > + > **Developer ID Application**. Only the Account Holder can create it.
2. Notary account (once): create an app-specific password at appleid.apple.com > Sign-In and Security > App-Specific Passwords, then store it in the keychain (it asks for the password). Your Team ID is under developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Build, passing the SHA-1 of the `Developer ID Application: …` certificate:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

The app and the bundled ffmpeg are signed with the hardened runtime and a secure timestamp (both required for notarization), and the notary profile is checked before the build starts. If the checks pass, the dmg is signed, submitted for notarization (usually a few minutes), stapled, and checked with Gatekeeper for "Notarized Developer ID". If Apple rejects it, the script prints Apple's log and exits. Use `--notary-profile` for a different profile name, or `--no-notarize` to test signing only.
Do not distribute an app built with `pnpm build:app` (local dev, GPL).

**Auto-update files**: when notarizing, the script also writes `Dadumi_<version>_aarch64.app.tar.gz`, `.sig` and `latest.json` to `release/bundle/updater/` (the app is notarized and stapled on its own, then archived and signed). Installed copies read `latest.json` from the latest GitHub release, so upload these three files to the release along with the dmg. The update signing key is separate from Apple certificates: create it once (below) and put the contents of the `.pub` file in `plugins.updater.pubkey` in `tauri.conf.json`. **If you lose the key, you can no longer ship updates to installed copies**, so back it up. Key path: `--updater-key`; password: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` or the keychain item `dadumi-updater`; to skip these files: `--no-updater` ([docs/distribution.md](docs/distribution.md) section 10, in Korean).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

The LGPL build has no x264 or x265, so the "Software 2-pass" mode is hidden. The default mode (hardware HEVC auto quality) is not affected.

Run in development mode:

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

Tests that encode real video (`src/core/e2e*.test.ts`) only run when you give a sample video path in an environment variable.

## Structure

```
app/
  src/core/         core logic: editing, music layout, color correction, command building, queue, quality tuning (with tests)
  src/components/   UI components (timeline editor, output settings, queue, color compare, system check)
  src/i18n/         i18next setup, language selection and the catalog test
  src/locales/      UI text per language (ko = source; native.json is used by the Rust side)
  src-tauri/        Rust backend (running ffmpeg and progress, files, menus, quit handling)
  scripts/          ffmpeg bundling scripts
docs/               design and improvement plans, distribution and publishing checks, runtime dependencies (in Korean)
```

Built with [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite and [i18next](https://www.i18next.com); video processing by [FFmpeg](https://ffmpeg.org).

## Documents (in Korean)

- [docs/agents.en.md](docs/agents.en.md) (English) — using Dadumi from AI agents (Claude, Codex, …): connecting the MCP server, handing over files with `open`, the project file (.dadumi) format and its [JSON Schema](docs/dadumi-project.schema.json)
- [docs/dev-setup.md](docs/dev-setup.md) — continuing development on another Mac: tools, building, tests, measurement and test modes
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — encoding performance measurements and results, goal text for the next work (section 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — improvement plan and results
- [docs/distribution.md](docs/distribution.md) — GitHub releases and App Store distribution
- [docs/runtime-deps.md](docs/runtime-deps.md) — components needed at runtime and how ffmpeg is provided
- [docs/publish-check.md](docs/publish-check.md) — checks before going public, name and trademark research

## Changes

User-visible features by date (newest first). The full history is in the [Korean README](README.md#변경-이력).

### 2026-12-02
- **Preview copies**: 4K sources and files that can't play directly (mkv, mts, avi and so on) get a small copy made in the background, shown over the source while you drag (1–3 ms seeks). The source comes back when you let go, and files that can't play directly are played from the copy.

### 2026-11-30
- **Permission guidance for first install**: when macOS asks for folder or drive access, it now shows why, in 16 languages (Info.plist and `InfoPlist.strings`). When access is blocked, errors, the queue and the system check show where to allow it and an "Open Settings" button. The automatic check at launch no longer touches an output folder on an external drive, NAS or the Documents folder, so no prompt appears right at launch. Sources blocked by macOS are no longer shown as "original missing", an output folder on an unplugged drive now says "The drive isn't connected" instead of "permission denied", and the notification row in the system check, which always said "Allowed", now points to System Settings.
- **Release builds**: `pnpm build:release` builds with the LGPL ffmpeg, checks signing, licenses and the minimum macOS, and notarizes when given a Developer ID certificate. First release: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Project file checks**: the frame rate expression, settings and source paths in project files are checked, so a crafted file can't append ffmpeg filters.
- **Listen to songs from the music list** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): a ▶/■ button on each song plays just that song, one at a time.
  - Below the playing song, a waveform progress bar and the time; click the bar to jump.
  - The song cut at the video's end gets "Hear the cut", which plays the 10 seconds before the cut with the same fade-out as the encode and stops at the cut, marked by an orange line on the bar.
  - Plays at the matched loudness when "Match loudness of each song" is on (all songs lowered by the same ratio if any would go over 100%), and the list and the main preview stop each other so they never play together.
  - New text in all 16 languages.
- **Filmstrip** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): pieces on the video track show scene pictures, and hovering over or dragging on the timeline shows the scene and time at that spot.
  - One ffmpeg pass reads only keyframes (hardware decoding, low priority) and writes a picture every 2 seconds, cached per file (path, size, modified time). Sets unused for 60 days and anything over 1 GB are removed at startup.
  - While pictures are being made, the ones made so far appear every 1.5 seconds. A 30-minute SD-card source takes over 20 minutes to finish, and before this nothing showed until it was done.
  - **Used parts first**: pictures were still made from the start of the file, so if the timeline used a late part (say minute 24), its pictures came after more than 20 minutes and the piece was a dark blank until then. Now the used parts (5 seconds around each piece) get about 40 pictures per file first by jumping straight to those times (about 0.6 s each), and the in-order fill runs after every file has done this. With three 30-minute 4K sources on an SD card, the used parts filled in 15–25 seconds per file, all three within a minute (before: over 25 minutes per file). Both steps reading the same source at once slows both on an SD card, so they run one after the other.
  - Spots without a picture yet keep the clip-color bar instead of a dark blank.
  - Quitting the app also stops the ffmpeg that makes the pictures.
- **Skip scaling that isn't needed** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): a clip that already matches the output (size, limited range, square pixels, no rotation) is encoded without scale/pad. Anything unknown keeps the full chain; the values are saved in project files (and read again when a file is relinked). Quality-check test encodes use the same filter.
- **First-launch language** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): the first screen and the system check no longer flash in Korean; without a saved choice the app starts in the macOS language (English if unsupported).
- **Fixed signing for dev builds**: with `APPLE_SIGNING_IDENTITY` set, the bundled ffmpeg, ffprobe and libraries are signed with the same certificate as the app, so macOS sees a rebuild as the same app (see [Building](#building)).
- **No leftovers on NAS output folders**: the output folder write check no longer leaves `._.dadumi-check-…` files on SMB volumes.

### 2026-11-29
- **Dragging the playhead**: big moves show the nearest keyframe first so even 4K sources follow right away, and stopping or releasing settles on the exact frame. It snaps to boundaries, start, end and I/O marks (`⌘`: off), `⌥` gives 1/10-speed fine movement, and a trackpad swipe nudges it. An arrow key step is one frame at the source fps.
- **Music in preview**: with music added, playback plays the set music instead of the original sound (or mixed with it when kept), at the same places, levels and fades as the encode.
- **Languages**: the UI is available in 16 languages, follows the macOS language by default, and can be switched in the top bar or under View > Language.
- **Output mode**: each project chooses "Join into one / One per clip", and "Add to Queue" follows it.
- **Color styles**: per-clip styles are chosen only with "One per clip". Join into one uses one style, with only "No correction" per clip.
- **Queue job origin**: each job shows which project and mode it came from, and for One per clip, which clip it is.
- **Shuffled music**: songs are shuffled so the same song never plays twice in a row; "Reshuffle" makes a new order. With One per clip, each video gets a different order.
- **Start song**: pick the song that plays at the very beginning, in list order or shuffled.
- **Speed choice for long jobs**: jobs of 5 minutes or longer measure split-encoding speed on the actual source (estimate within ±5% for a 30-minute job on a Mac mini M6).
- **Add to Queue progress**: after "Add to Queue" (⌘E) the app shows each step until the job is queued (speed tests, decode/read/write checks, waiting for the device benchmark) with elapsed time, progress and time left, then confirms "✓ Added to the queue". The button is locked while adding, and "Cancel" stops a measurement at once.
- **Encoding queue tab bottom bar**: shows "▶ Start Encoding / ⏸ Pause" and "Clear Finished" instead of "Add to Queue". Per-job cancel and remove stay in the list.

## License and notices

- Dadumi's code is under the [MIT License](LICENSE).
- The FFmpeg included with the app runs as a separate program. Distribution builds use **LGPL** ffmpeg and include the license text and build information (`Contents/Resources/licenses/`). The Homebrew ffmpeg in local development builds is **GPLv3** with x264 and x265, so it isn't used for distribution.
- Dadumi is not affiliated with Blackmagic Design or DaVinci Resolve.

## Name

"Dadumi" (다듬이) is a traditional Korean tool for beating cloth smooth, and the word comes from "다듬다" (to trim, to refine). The app is named after what it does: cutting and joining recorded videos and refining them into one. Its early development name was MiniCut (changed because apps and projects with that name exist; see [docs/publish-check.md](docs/publish-check.md) section 6).
