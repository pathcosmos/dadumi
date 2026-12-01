# AI 에이전트로 Dadumi 쓰기

**한국어** · [English](agents.en.md)

Claude, Codex 같은 AI 데스크탑·CLI 도구가 Dadumi를 다룰 때 보는 안내입니다. 화면을 눌러서 하기 어려운 일(파일 고르기, 정확한 시각에 자르기, 숫자 입력, 진행 상황 읽기)은 **MCP 도구나 파일·명령으로** 하고, 화면은 결과를 눈으로 확인하는 데 씁니다.

## 1. MCP로 연결하기 (권장)

Dadumi 앱 안에 MCP 서버가 들어 있습니다. 에이전트에 한 번 등록하면 프로젝트 읽기·편집, 큐에 넣기, 인코딩 시작, 진행 상황 읽기를 모두 도구로 할 수 있습니다. Dadumi가 꺼져 있으면 첫 도구를 부를 때 켜집니다.

```bash
# Claude Code
claude mcp add dadumi -- /Applications/Dadumi.app/Contents/MacOS/dadumi --mcp

# Codex
codex mcp add dadumi -- /Applications/Dadumi.app/Contents/MacOS/dadumi --mcp
```

Claude 데스크탑 앱은 `claude_desktop_config.json`에 넣습니다.

```json
{
  "mcpServers": {
    "dadumi": { "command": "/Applications/Dadumi.app/Contents/MacOS/dadumi", "args": ["--mcp"] }
  }
}
```

- Codex는 MCP 도구를 부를 때마다 승인을 묻습니다. `codex exec`처럼 물을 사람이 없을 때는 `~/.codex/config.toml`의 `[mcp_servers.dadumi]`에 `default_tools_approval_mode = "approve"`를 넣어야 도구가 실행됩니다.
- 도구마다 읽기 전용(`readOnlyHint`)·되돌릴 수 없음(`destructiveHint`) 표시가 붙어 있어, 클라이언트가 묻지 않고 실행할 도구를 고를 수 있습니다.

### 도구

| 도구 | 하는 일 |
|---|---|
| `get_status` | 지금 프로젝트(이름·파일·저장 안 한 변경·클립 수·길이·인코딩을 막는 문제), 큐 요약, 창 위쪽 알림. **처음에 부르세요** |
| `get_project` | 지금 프로젝트를 `.dadumi` 문서로 (2절 형식) |
| `set_project` | `.dadumi` 문서로 프로젝트 바꾸기. 준 칸만 바뀌고 빠진 칸은 그대로. 경로만 써도 됨 |
| `open_project` | `.dadumi` 파일 열기. 저장 안 한 변경이 있으면 `discard_unsaved: true`일 때만 |
| `add_files` | 영상은 타임라인 끝에, 음악은 음악 목록에 추가 |
| `save_project` | 프로젝트 파일에 저장. `path`를 주면 그곳에 저장하고 그 파일이 프로젝트 파일이 됨 |
| `update_settings` | 출력 설정(2절 settings 키)·이름·결과 방식 바꾸기. 받지 않은 키는 `rejected`로 알림 |
| `enqueue` | 창 없이 큐에 추가: `outputDir`에 `nameRule` 이름으로, 화질이 같은 가장 빠른 방법으로 (재는 데 1분까지) |
| `get_queue` | 작업마다 상태·진행률(0~1)·남은 시간(초)·출력 경로·오류 |
| `start_encoding` / `pause_encoding` | 인코딩 시작 / 다음 작업 시작 멈춤 (지금 작업은 계속) |
| `cancel_job` | 작업 취소 (진행 중이면 멈추고 덜 된 파일 삭제) |
| `retry_job` / `remove_job` / `clear_finished` | 실패·취소한 작업 다시 하기 / 진행 중이 아닌 작업 빼기 / 끝난 작업 모두 정리 (출력 파일은 그대로) |
| `get_frame` | 타임라인의 한 시각을 그림(가로 640px JPEG)으로. 기본은 인코딩할 때와 같은 색 보정, `original: true`면 원본 그대로. 시각을 안 주면 재생 위치 |
| `list_presets` / `apply_preset` / `save_preset` | 프리셋(출력 설정 + 음악 목록) 보기 / 적용(설정과 음악 목록을 바꿈) / 지금 것으로 저장 |

### 흔한 순서

1. `get_status` → 2. `add_files` 또는 `set_project`(구간 `segments`까지 한 번에) → 3. `update_settings`(`outputDir` 등) → 4. `enqueue` → 5. `start_encoding` → 6. 모든 작업이 `done`이 될 때까지 `get_queue`.

에이전트가 도구를 쓰는 동안 창 위쪽에 "AI 에이전트 조작 중"이 보이고(마지막 도구 뒤 30초), 하는 일은 모두 창에 그대로 보이며, 타임라인·음악 변경은 편집 › 실행 취소로 되돌릴 수 있습니다. 설정 변경은 화면에서 바꾼 것처럼 다음 실행에도 남습니다.

### 연결 방식

`dadumi --mcp`는 창을 띄우지 않는 작은 중계기입니다. 에이전트와 표준 입출력으로 MCP를 주고받고, 도구 호출은 켜져 있는 앱의 소켓(`~/Library/Application Support/com.pathcosmos.dadumi/mcp.sock`, 이 사용자만 읽고 쓰기)으로 넘깁니다. 네트워크 포트는 열지 않습니다. 개발 빌드를 설치한 앱과 함께 돌릴 때는 두 쪽 모두 `DADUMI_MCP_SOCKET` 환경 변수로 다른 소켓을 쓰게 할 수 있습니다.

## 2. 파일 넘기기 — 파일 열기 창 없이

MCP를 쓰지 않을 때의 방법입니다.

macOS의 `open` 명령으로 파일을 넘깁니다. 앱이 꺼져 있으면 켜면서, 켜져 있으면 그 창으로 받습니다.

```bash
# 영상·음악 추가 (지금 프로젝트 끝에 이어 붙음, 음악은 음악 목록에)
open -a Dadumi /Users/me/Movies/a.mp4 /Users/me/Movies/b.mp4 /Users/me/Music/song.m4a

# 프로젝트 열기
open /Users/me/Projects/trip.dadumi          # .dadumi가 Dadumi에 연결돼 있을 때
open -a Dadumi /Users/me/Projects/trip.dadumi
```

- 설치하지 않은 개발 빌드는 앱 이름 대신 경로를 줍니다: `open -a /path/to/Dadumi.app 파일…`
- 저장하지 않은 변경이 있는 상태에서 프로젝트를 열면 "그래도 열까요?" 확인 창이 뜹니다(네이티브 창이라 버튼 이름으로 누를 수 있음).
- 프로젝트와 영상을 함께 넘기면 프로젝트를 먼저 열고 영상을 그 뒤에 붙입니다.
- 이미 타임라인에 있는 영상 파일은 다시 붙지 않습니다(같은 파일 중복 방지). 같은 파일의 여러 구간은 프로젝트 파일의 `segments`로 정합니다.

## 3. 프로젝트 파일(.dadumi) 직접 쓰기

`.dadumi`는 JSON입니다. 에이전트는 편집 계획을 이 파일로 만들고 MCP의 `open_project`·`set_project`나 2절의 `open` 명령으로 엽니다. 스키마: [dadumi-project.schema.json](dadumi-project.schema.json)

### 가장 작은 파일

```json
{
  "app": "Dadumi",
  "version": 1,
  "clips": [{ "path": "/Users/me/Movies/a.mp4" }, { "path": "/Users/me/Movies/b.mp4" }]
}
```

경로만 있으면 됩니다. 길이·해상도·프레임레이트·소리 유무는 열 때 앱이 원본을 읽어(ffprobe) 채웁니다. 이렇게 채운 프로젝트는 "저장 안 한 변경"으로 보이고, 저장하면 채운 정보가 파일에 남습니다.

### 자르기·음악·설정까지

```json
{
  "app": "Dadumi",
  "version": 1,
  "name": "제주 여행",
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

### 필드

| 필드 | 필수 | 뜻 |
|---|---|---|
| `app` | ✅ | `"Dadumi"` |
| `version` | ✅ | `1` |
| `name` | | 프로젝트 이름. 출력 파일 이름 규칙의 `{name}`·`{project}` |
| `mode` | | `"join"`(기본, 타임라인 전체를 영상 1편) · `"each"`(클립마다 영상 1편) |
| `clips[]` | | 타임라인에 올릴 영상, 순서대로 이어짐 |
| `clips[].path` | ✅ | **절대 경로** (`/`로 시작). `http:` 같은 주소나 상대 경로는 받지 않음 |
| `clips[].segments[]` | | 남길 구간 `{ "start": 초, "end": 초 }` — **원본 파일 기준 시각**. 없거나 비면 클립 전체. 원본 길이를 넘는 부분은 잘라 냄 |
| `clips[].colorStyle` | | 이 클립만 다른 색 스타일: `auto` `natural` `standard` `vivid` `clear` `night` `none` |
| `clips[].compound` | | 같은 값을 가진 **바로 이어진** 클립들을 컴파운드 클립 하나로 묶음 |
| `clips[].name`, `id` | | 없으면 파일 이름, 자동 id |
| `music[]` | | 음악 목록, 순서대로 이어짐 |
| `music[].path` | ✅ | 절대 경로 |
| `music[].first` | | `true`면 시작곡 (하나만) |
| `settings` | | 출력 설정. 빠진 키는 기본값, 모르는 키·틀린 값은 버림 (아래 표) |

`duration`, `width`, `height`, `fps`, `hasAudio` 같은 원본 정보는 앱이 저장할 때 쓰는 값입니다. 직접 쓸 필요는 없습니다(쓰면 그 값을 믿고, 해상도가 빠졌으면 다시 읽음).

### settings

| 키 | 기본값 | 값 |
|---|---|---|
| `encodeMode` | `"auto"` | `auto`(자동 화질) · `fixed`(고정 비트레이트) · `software`(x265 2-pass, 매우 느림) |
| `quality` | `"balanced"` | `balanced` · `high` |
| `resolution` | `"source"` | `source` · `2160` · `1080` · `720` (짧은 변 기준) |
| `fps` | `"source"` | `"source"` 또는 숫자 (예: `30`, `29.97`, `60`) |
| `codec` | `"hevc_videotoolbox"` | `hevc_videotoolbox` · `h264_videotoolbox` · `libx265` · `libx264` |
| `videoBitrateMbps` | `60` | `fixed`일 때 비트레이트 |
| `audioBitrateKbps` | `320` | |
| `color` | `"auto"` | `auto`(자동 보정) · `none` · `lut` |
| `colorStyle` | `"auto"` | `auto` `natural` `standard` `vivid` `clear` `night` |
| `colorStrength` | `0.7` | 0~1 |
| `lutPath` | `null` | `color: "lut"`일 때 .cube 파일 |
| `musicFadeInSec` / `musicFadeOutSec` | `0` / `3` | 초 |
| `musicRepeat` | `true` | 음악이 짧으면 반복 |
| `musicShuffle` / `musicSeed` | `false` / `1` | 무작위 순서와 그 순서를 정하는 값 |
| `originalAudio` | `"drop"` | `drop`(원본 소리 빼기) · `keep`(유지, 음악과 섞기) |
| `originalVolume` / `musicVolume` | `1` / `1` | 0~2 |
| `musicNormalize` | `false` | 곡마다 소리 크기 맞추기 (-16 LUFS) |
| `outputDir` | `null` | 출력 폴더. `null`이면 `~/Movies/Dadumi` |
| `nameRule` | `"{name}_edit"` | `{name}` `{project}` `{file}` `{date}`(촬영일) `{today}` |
| `askEachTime` | `false` | 큐에 넣을 때마다 저장 창을 띄움 — 에이전트는 `false`로 둘 것 |

### 열었을 때 원본을 읽지 못하면

- 길이를 모르는 클립·곡(경로만 쓴 것)은 프로젝트에서 빼고, 화면 위쪽에 뺀 파일 이름을 알립니다.
- 길이가 적힌 클립(앱이 저장한 파일)은 그대로 두고 "원본 없음"으로 표시합니다. 외장 드라이브를 연결하면 다시 찾습니다.

## 4. MCP 없이 화면에서 할 일

메뉴바는 접근성 API로 잘 보이고 이름이 바뀌지 않아, 화면 버튼보다 안정적입니다.

| 할 일 | 메뉴 |
|---|---|
| 큐에 추가 | 인코딩 › 큐에 추가 (속도 선택 창이 뜨면 "이대로 큐에 추가") |
| 인코딩 시작·멈춤 | 인코딩 › 인코딩 시작 / 멈춤 |
| 프로젝트 저장 | 파일 › 저장 (처음이면 저장 창이 뜸 — 직접 쓴 파일을 열었다면 그 경로에 바로 저장) |
| 실행 취소 | 편집 › 실행 취소 |
| 정확한 시각으로 이동 | 재생 버튼 옆 시각 칸(접근성 이름 "재생 위치 시각")을 누르고 `1:23.5`나 `83.5`를 친 뒤 Enter. 칸에서 나오므로 바로 B(자르기)·I/O(구간)를 쓸 수 있음. 읽을 수 없는 글이면 칸이 빨갛게 남고, Esc는 취소 |
| 숫자 칸 고치기 | 칸을 누르면 값 전체가 선택되므로 바로 새 값을 치고 Enter (예: 음악 페이드아웃). 범위를 넘으면 끝값으로, 비우고 나가면 원래 값으로 |

결과 영상은 `settings.outputDir`(기본 `~/Movies/Dadumi`)에 `nameRule` 이름으로 생깁니다.

## MCP로 아직 못 하는 것

스타일 비교 창, 환경 점검, 컴파운드 만들기·조각 단위 편집(자르기는 `segments`로), LUT 고르기는 화면에서 합니다.
