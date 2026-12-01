# Using Dadumi from AI agents

[한국어](agents.md) · **English**

A guide for AI desktop and CLI tools (Claude, Codex, …) that drive Dadumi. Do the things that are hard by clicking — picking files, cutting at an exact time, typing numbers, reading progress — **with MCP tools, or files and commands**, and use the screen to check the result by eye.

## 1. Connecting over MCP (recommended)

Dadumi has an MCP server built in. Register it with your agent once, and reading and editing the project, adding to the queue, starting encoding and reading progress are all tools. If Dadumi isn't running, the first tool call opens it.

```bash
# Claude Code
claude mcp add dadumi -- /Applications/Dadumi.app/Contents/MacOS/dadumi --mcp

# Codex
codex mcp add dadumi -- /Applications/Dadumi.app/Contents/MacOS/dadumi --mcp
```

For the Claude desktop app, add it to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "dadumi": { "command": "/Applications/Dadumi.app/Contents/MacOS/dadumi", "args": ["--mcp"] }
  }
}
```

- Codex asks for approval before each MCP tool call. When nobody is there to answer (for example `codex exec`), add `default_tools_approval_mode = "approve"` under `[mcp_servers.dadumi]` in `~/.codex/config.toml`, or the tools won't run.
- Each tool is marked read-only (`readOnlyHint`) or destructive (`destructiveHint`), so clients can choose which ones to run without asking.

### Tools

| Tool | What it does |
|---|---|
| `get_status` | The open project (name, file, unsaved changes, clip count, length, problems that block encoding), a queue summary, and the message at the top of the window. **Call it first** |
| `get_project` | The current project as a `.dadumi` document (format in section 3) |
| `set_project` | Change the project with a `.dadumi` document. Only the fields you give change; paths alone are enough |
| `open_project` | Open a `.dadumi` file. With unsaved changes, only if `discard_unsaved: true` |
| `add_files` | Add videos to the end of the timeline and audio to the music list |
| `save_project` | Save to the project's file. With `path`, save there and make it the project's file |
| `update_settings` | Change output settings (section 3 settings keys), the name or the mode. Keys that weren't accepted come back in `rejected` |
| `enqueue` | Add to the queue with no dialogs: into `outputDir`, named by `nameRule`, with the fastest method that keeps the same picture (measuring can take up to a minute) |
| `get_queue` | Each job's status, progress (0–1), seconds left, output path and error |
| `start_encoding` / `pause_encoding` | Start encoding / stop starting new jobs (the current one keeps going) |
| `cancel_job` | Cancel a job (a running one stops and its unfinished file is deleted) |
| `retry_job` / `remove_job` / `clear_finished` | Re-queue a failed or cancelled job / remove a job that isn't running / clear all finished jobs (output files stay) |
| `get_frame` | A still (640 px wide JPEG) of the timeline at a time. By default with the color correction the encode will use; `original: true` shows the source as is. Without a time, the playhead |
| `list_presets` / `apply_preset` / `save_preset` | See presets (output settings + music list) / apply one (replaces settings and music list) / save the current ones |

### A typical run

1. `get_status` → 2. `add_files` or `set_project` (with `segments` in one go) → 3. `update_settings` (`outputDir` and so on) → 4. `enqueue` → 5. `start_encoding` → 6. `get_queue` until every job is `done`.

While an agent uses the tools, the window shows "AI agent at work" at the top (until 30 seconds after the last call), everything it does shows in the window, and timeline and music changes can be undone with Edit › Undo. Settings changes stay for the next launch, as if they were made on screen.

### How it connects

`dadumi --mcp` is a small relay with no window. It speaks MCP with the agent over standard input and output, and passes tool calls to the running app's socket (`~/Library/Application Support/com.pathcosmos.dadumi/mcp.sock`, readable and writable only by you). No network port is opened. To run a development build alongside the installed app, point both sides at another socket with the `DADUMI_MCP_SOCKET` environment variable.

## 2. Handing over files — no Open dialog

Use this when you don't use MCP.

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

## 3. Writing a project file (.dadumi)

A `.dadumi` file is JSON. Write your edit plan as one and open it with MCP's `open_project` or `set_project`, or with `open` as in section 2. Schema: [dadumi-project.schema.json](dadumi-project.schema.json)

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

## 4. What to do on screen without MCP

The menu bar is fully exposed to the Accessibility API and its titles are stable, so it is more reliable than on-screen buttons.

| Task | Menu (Korean UI shown first) |
|---|---|
| Add to queue | 인코딩 › 큐에 추가 — Encode › Add to Queue (if a speed-choice dialog appears, press its "이대로 큐에 추가 / Add to Queue" button) |
| Start / pause encoding | 인코딩 › 인코딩 시작 / 멈춤 — Encode › Start / Pause Encoding |
| Save project | 파일 › 저장 — File › Save (saves straight to the opened file's path) |
| Undo | 편집 › 실행 취소 — Edit › Undo |
| Go to an exact time | Click the time field next to the play button (accessibility name "Playhead time"), type `1:23.5` or `83.5` and press Enter. Focus leaves the field, so B (split) and I/O (range) work right away. Text it can't read keeps the field open and red; Esc cancels |
| Change a number field | Clicking a field selects its whole value, so just type the new value and press Enter (e.g. music fade-out). Out-of-range values become the nearest limit; leaving it empty restores the old value |

The finished video appears in `settings.outputDir` (default `~/Movies/Dadumi`), named by `nameRule`.

## Not yet possible over MCP

The style comparison window, the system check, compound clips and piece-level edits (cut with `segments` instead), and choosing a LUT are done on screen.
