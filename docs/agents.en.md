# Using Dadumi from AI agents

[한국어](agents.md) · **English**

A guide for AI desktop and CLI tools (Claude, Codex, …) that drive Dadumi. Do the things that are hard by clicking — picking files, cutting at an exact time, typing numbers — **with files and commands**, and use the screen to check the result and start encoding.

## 1. Handing over files — no Open dialog

Use macOS `open`. If Dadumi isn't running it starts; if it is, the running window receives the files.

```bash
# Add videos and music (videos go to the end of the timeline, audio to the music list)
open -a Dadumi /Users/me/Movies/a.mp4 /Users/me/Movies/b.mp4 /Users/me/Music/song.m4a

# Open a project
open /Users/me/Projects/trip.dadumi          # when .dadumi is associated with Dadumi
open -a Dadumi /Users/me/Projects/trip.dadumi
```

- For an uninstalled development build, pass the app's path: `open -a /path/to/Dadumi.app file…`
- Opening a project while there are unsaved changes shows a native confirmation sheet (its buttons are reachable by name).
- If you pass a project and media together, the project opens first and the media is appended to it.
- A video already on the timeline isn't added again (duplicate guard). For several ranges of one file, use `segments` in a project file.

## 2. Writing a project file (.dadumi)

A `.dadumi` file is JSON. Write your edit plan as one and open it as above. Schema: [dadumi-project.schema.json](dadumi-project.schema.json)

### Smallest file

```json
{
  "app": "Dadumi",
  "version": 1,
  "clips": [{ "path": "/Users/me/Movies/a.mp4" }, { "path": "/Users/me/Movies/b.mp4" }]
}
```

Paths are enough. Dadumi reads each source (ffprobe) when it opens the project and fills in duration, size, frame rate and whether it has sound. A project filled in this way shows as having unsaved changes; saving writes the filled-in values to the file.

### With cuts, music and settings

```json
{
  "app": "Dadumi",
  "version": 1,
  "name": "Jeju trip",
  "mode": "join",
  "clips": [
    { "path": "/Volumes/SD/DCIM/001.mp4", "segments": [{ "start": 0, "end": 12.5 }, { "start": 30, "end": 41 }] },
    { "path": "/Volumes/SD/DCIM/002.mp4", "segments": [{ "start": 5, "end": 20 }], "colorStyle": "vivid" }
  ],
  "music": [
    { "path": "/Users/me/Music/a.m4a", "first": true },
    { "path": "/Users/me/Music/b.m4a" }
  ],
  "settings": {
    "musicFadeInSec": 1,
    "musicFadeOutSec": 5,
    "musicShuffle": true,
    "originalAudio": "drop",
    "resolution": "1080",
    "nameRule": "{date}_{project}"
  }
}
```

### Fields

| Field | Required | Meaning |
|---|---|---|
| `app` | ✅ | `"Dadumi"` |
| `version` | ✅ | `1` |
| `name` | | Project name; `{name}` / `{project}` in the output name rule |
| `mode` | | `"join"` (default: the whole timeline as one video) · `"each"` (one video per clip) |
| `clips[]` | | Videos on the timeline, played in order |
| `clips[].path` | ✅ | **Absolute path** (starts with `/`). URLs and relative paths are rejected |
| `clips[].segments[]` | | Ranges to keep, `{ "start": sec, "end": sec }`, in **the source file's own time**. Missing or empty = the whole clip. Anything past the source's end is trimmed |
| `clips[].colorStyle` | | Per-clip color style: `auto` `natural` `standard` `vivid` `clear` `night` `none` |
| `clips[].compound` | | **Adjacent** clips with the same value become one compound clip |
| `clips[].name`, `id` | | Default to the file name and a generated id |
| `music[]` | | Music list, played in order |
| `music[].path` | ✅ | Absolute path |
| `music[].first` | | `true` makes it the opening track (only one) |
| `settings` | | Output settings. Missing keys take defaults; unknown keys and invalid values are dropped (table below) |

Source details such as `duration`, `width`, `height`, `fps` and `hasAudio` are what Dadumi itself writes. You don't need to write them; if you do, they are trusted (and re-read if size is missing).

### settings

| Key | Default | Values |
|---|---|---|
| `encodeMode` | `"auto"` | `auto` (auto quality) · `fixed` (constant bitrate) · `software` (x265 2-pass, very slow) |
| `quality` | `"balanced"` | `balanced` · `high` |
| `resolution` | `"source"` | `source` · `2160` · `1080` · `720` (short side) |
| `fps` | `"source"` | `"source"` or a number (e.g. `30`, `29.97`, `60`) |
| `codec` | `"hevc_videotoolbox"` | `hevc_videotoolbox` · `h264_videotoolbox` · `libx265` · `libx264` |
| `videoBitrateMbps` | `60` | Bitrate for `fixed` |
| `audioBitrateKbps` | `320` | |
| `color` | `"auto"` | `auto` (auto correction) · `none` · `lut` |
| `colorStyle` | `"auto"` | `auto` `natural` `standard` `vivid` `clear` `night` |
| `colorStrength` | `0.7` | 0–1 |
| `lutPath` | `null` | .cube file for `color: "lut"` |
| `musicFadeInSec` / `musicFadeOutSec` | `0` / `3` | Seconds |
| `musicRepeat` | `true` | Loop music when it's shorter than the video |
| `musicShuffle` / `musicSeed` | `false` / `1` | Random order and the value that fixes it |
| `originalAudio` | `"drop"` | `drop` (remove source sound) · `keep` (keep it, mixed with music) |
| `originalVolume` / `musicVolume` | `1` / `1` | 0–2 |
| `musicNormalize` | `false` | Match loudness across tracks (-16 LUFS) |
| `outputDir` | `null` | Output folder; `null` = `~/Movies/Dadumi` |
| `nameRule` | `"{name}_edit"` | `{name}` `{project}` `{file}` `{date}` (shooting date) `{today}` |
| `askEachTime` | `false` | Show a Save dialog on every enqueue — agents should leave this `false` |

### When a source can't be read on open

- Clips and tracks with no known duration (path-only entries) are left out, and the names are shown at the top of the window.
- Clips that already have a duration (files Dadumi saved) stay and show as "source missing"; Dadumi finds them again when the drive is reconnected.

## 3. What to do on screen afterwards

The menu bar is fully exposed to the Accessibility API and its titles are stable, so it is more reliable than on-screen buttons.

| Task | Menu (Korean UI shown first) |
|---|---|
| Add to queue | 인코딩 › 큐에 추가 — Encode › Add to Queue (if a speed-choice dialog appears, press its "이대로 큐에 추가 / Add to Queue" button) |
| Start / pause encoding | 인코딩 › 인코딩 시작 / 멈춤 — Encode › Start / Pause Encoding |
| Save project | 파일 › 저장 — File › Save (saves straight to the opened file's path) |
| Undo | 편집 › 실행 취소 — Edit › Undo |

The finished video appears in `settings.outputDir` (default `~/Movies/Dadumi`), named by `nameRule`.

## Not yet possible

- Reading encoding progress or the timeline state without looking at the screen.
- Adding to the queue and starting encoding without the UI (menu).

Both are planned for an MCP server (read app state and send commands).
