# 다른 Mac에서 개발 이어 하기: 환경 준비

작성일: 2026-11-28 · 기준 기기: M4 Max, macOS 27.2.1 (이 문서의 버전 표는 이 Mac에서 쓴 것)

새 Mac에서 저장소를 받고, 앱을 빌드하고, 테스트와 측정까지 돌릴 수 있게 하는 순서다.
이어서 할 작업은 [encode-optimization-plan.md 12절](encode-optimization-plan.md#12-다음-goal-text-2026-11-28)의 goal text를 쓴다.

## 1. 먼저 알아 둘 것

- **Apple Silicon(arm64) Mac만** 된다. 번들 ffmpeg가 arm64 전용이고 Intel 빌드는 없다.
- 로컬 개발용 빌드는 Homebrew ffmpeg(GPL)를 복사해 넣으므로 **빌드한 Mac의 macOS 버전 이상에서만** 돈다.
  배포용 빌드(LGPL ffmpeg)는 macOS 13 이상.
- 저장소는 **공개**(`pathcosmos/dadumi`, 2026-11-30 공개 전환)다. 커밋에 넣는 내용(경로·주소·개인 정보)은 공개된다고 보고 쓴다.
- 저장소에 없는 것 (`.gitignore`):
  - `sample-mov/` — 개인 촬영 원본(이 Mac에서 8.9GB). 필요하면 직접 옮긴다. 외부 서비스에 올리지 않는다.
  - `app/src-tauri/resources/` — 번들 ffmpeg. 빌드 때 만든다 (3절).
  - `node_modules`, `dist`, `target`, `gen` — 빌드 결과.
- **앱 데이터는 기기마다 따로**다. 프로젝트 자동 보관·큐·설정·기기 프로필은
  `~/Library/Application Support/com.pathcosmos.dadumi` 와 `~/Library/WebKit/com.pathcosmos.dadumi` 에 있고 저장소에 없다.
  새 Mac에서는 빈 상태로 시작하고, 첫 실행의 환경 점검에서 그 Mac의 기기 프로필(인코더·디코더 처리량)을 새로 잰다.

## 2. 설치

### Xcode

Rust 쪽이 macOS SDK(Foundation, `NSProcessInfo`)에 링크하므로 Xcode 또는 Command Line Tools가 있어야 한다.
이 Mac은 Xcode 전체를 쓴다 (`xcode-select -p` → `/Applications/Xcode.app/Contents/Developer`).

```bash
xcode-select --install
```

Xcode를 처음 설치했다면 라이선스 동의와 첫 실행 구성요소 설치를 한 번 한다 (Xcode를 한 번 열면 된다).

### Homebrew 패키지

```bash
brew install node pnpm rust python ffmpeg gh
```

| 도구 | 이 Mac의 버전 | 쓰는 곳 |
|---|---|---|
| Node.js | 26.8.1 | 프론트엔드 빌드, vitest |
| pnpm | 10.33.0 | 패키지 관리 (`pnpm-lock.yaml`) |
| Rust (rustc / cargo) | 1.98.1 (Homebrew) | Tauri 백엔드, `cargo test`. rustup으로 설치해도 된다 |
| Python | 3.15.2 | `scripts/*.py` (번들, 측정) |
| ffmpeg | 9.0.2 (Homebrew) | 로컬 개발용 번들, ffmpeg가 필요한 테스트, 측정 스크립트 |
| GitHub CLI | 2.102.0 | PR·릴리스 관리, 배포용 ffmpeg 릴리스 받기 |

- Homebrew ffmpeg에는 `libvmaf`, `hevc_videotoolbox`가 들어 있어야 한다 (자동 화질 분석과 하드웨어 인코딩). 확인:

```bash
ffmpeg -hide_banner -encoders | grep videotoolbox
```

```bash
ffmpeg -hide_banner -filters | grep vmaf
```

- 앱은 ffmpeg를 ① 앱 번들 `Contents/Resources/bin` → ② `/opt/homebrew/bin` → `/usr/local/bin` → `/usr/bin` 순서로 찾는다 (`lib.rs`).

## 3. 저장소 받기와 첫 빌드

```bash
gh auth login
```

```bash
gh repo clone pathcosmos/dadumi
```

```bash
cd dadumi/app && pnpm install
```

### 개발 모드

```bash
pnpm tauri dev
```

### 로컬 개발용 앱 (Homebrew ffmpeg를 넣음, GPL)

```bash
pnpm build:app
```

결과: `app/src-tauri/target/release/bundle/macos/Dadumi.app`. 측정·시험은 이 빌드로 한다.

고정 서명 (권장, README 빌드 절): 이 Mac의 키체인에 자기 "Apple Development" 인증서를 만들고(Xcode > Settings > Accounts) 그 SHA-1로 빌드한다.
인증서는 Mac마다 새로 만들거나 내보내 가져온다. 아래 배포용 빌드에도 같은 환경변수를 준다.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

### 배포용 앱 (LGPL ffmpeg, 릴리스 `ffmpeg-9.0.2-1`)

작업이 배포용 ffmpeg에서도 동작하는지 확인할 때 쓴다. `app/` 에서:

```bash
gh release download ffmpeg-9.0.2-1 -R pathcosmos/dadumi
```

```bash
shasum -a 256 -c dadumi-ffmpeg-9.0.2-lgpl-arm64.tar.gz.sha256
```

```bash
python3 scripts/bundle-ffmpeg.py --prebuilt dadumi-ffmpeg-9.0.2-lgpl-arm64.tar.gz
```

```bash
pnpm tauri build --bundles app
```

- `bundle-ffmpeg.py`는 `src-tauri/resources`를 덮어쓴다. 로컬 개발용으로 돌아가려면 `pnpm build:app`을 다시 한다.
- 배포용 바이너리만 따로 검사: `scripts/verify-ffmpeg.sh <bin 폴더>` (외부 의존, 최소 macOS, LGPL, 실제 인코딩·분석).
- 받은 압축 파일은 측정이 끝나면 지운다 (저장소에 넣지 않는다).

## 4. 테스트

```bash
cd app && pnpm vitest run
```

```bash
cd app/src-tauri && cargo test
```

새로 받은 저장소에서는 `cargo test` 전에 `pnpm bundle:ffmpeg`(또는 `pnpm build:app`)를 한 번 한다.
`src-tauri/resources/`가 없으면 빌드 스크립트가 "resource path `resources/lib` doesn't exist"로 실패한다.

**정상 결과 (2026-11-30, Mac mini M6):** vitest 30개 파일 중 23개 통과·7개 건너뜀, 테스트 273개 통과·9개 건너뜀. cargo 39개 통과.
`e2e-audio`의 음악 크기 맞추기 테스트는 다른 ffmpeg(예: Dadumi의 미리보기 그림 만들기)가 돌고 있을 때 5초 제한을 넘겨 실패한 적이 있다. 그 작업이 끝난 뒤 다시 돌리면 통과했다.

- 몇몇 테스트는 PATH의 `ffmpeg`로 실제 인코딩을 한다 (`parallel.test.ts`의 동시 인코딩·59.94fps 이음새, `e2e-music`, `e2e-audio`).
  **ffmpeg가 없거나 VideoToolbox HEVC가 없으면 건너뛰어 통과처럼 보인다.** 건너뜀 수가 9보다 많으면 2절의 ffmpeg 확인부터 한다.
- `cargo test`의 `keep_awake_holds_one_activity_while_busy`는 `pmset -g assertions`에 이 프로세스의 "Dadumi: encoding video"가 보이는지 확인한다.

### 실제 원본이 필요한 테스트 (환경변수가 있을 때만)

| 파일 | 환경변수 | 하는 일 |
|---|---|---|
| `e2e.test.ts` | `E2E_CLIP`, `E2E_DIR` | 실제 파일 통합 |
| `e2e-calibrate.test.ts` | `E2E_ORIG`, `E2E_OUT` | 자동 화질 분석 전체 흐름 |
| `e2e-color.test.ts` | `E2E_ORIG`, `E2E_OUT` | 색 분석 → 클립별 보정 → 인코딩 |
| `e2e-2pass.test.ts` | `E2E_ORIG`, `E2E_OUT` | 소프트웨어 x265 2-pass (GPL ffmpeg만) |
| `e2e-multi.test.ts` | `E2E_ORIG_DIR`, `E2E_MUSIC_DIR`, `E2E_OUT` | 여러 원본 합치기·자르기·음악 교체 |
| `e2e-slot.test.ts` | `E2E_SLOT`, `E2E_OUT` | 자동 보관된 프로젝트를 720p로 인코딩 |
| `e2e-devbench.test.ts` | `E2E_DEVBENCH=1` (`FFMPEG`로 실행 파일 지정) | 기기 측정을 실제로 (4K 인코딩 여러 번) |

`E2E_OUT`은 임시 폴더로 주고, 끝나면 그 안의 출력을 지운다.

## 5. 측정과 앱 시험 도구

| 도구 | 용도 |
|---|---|
| `app/scripts/bench-encode.py` | 읽기·디코딩·변환·색 보정·인코딩·쓰기를 단계별로 재기 (`--src`, `--out`, `--ffmpeg`, `--len`, `--repeat`, `--only`, `--no-raw`, `--md`, `--json`, `--label`) |
| `app/scripts/bench-output.py` | 출력 마무리 방식(faststart, 색인 자리 미리 잡기 등) 비교 |
| `app/scripts/mp4atoms.py` | 결과 파일의 최상위 원자 순서 (moov가 mdat보다 앞인지) |
| `iostat`, `pmset -g assertions`, `pmset -g log` | 측정 중 디스크 읽기 속도, 잠자기 막기, 화면 켜짐·꺼짐 |

```bash
python3 app/scripts/bench-encode.py --src <원본 영상> --out ~/Movies --ffmpeg <ffmpeg 경로> --md bench.md --json bench.json --label <기기 이름>
```

`enc-raw` 단계는 임시 폴더에 약 4GB를 쓴다. 공간이 모자라면 `--no-raw`.

### 앱 시험 모드 (`DADUMI_SMOKE_DIR`)

화면을 누르지 않고 실제 앱으로 큐를 돌려 보는 모드다. 앱에 **지금 열린 프로젝트의 클립**으로 작업 3개
(자동 화질 6초, 둘로 나눠 80초, 한 번에 80초)를 그 폴더에 출력하도록 큐에 넣고 바로 시작한다.

1. Dadumi가 인코딩 중이 아닌지 확인하고 앱을 끈다.
2. 앱 데이터 두 폴더를 백업한다 (위 1절의 경로). 시험 모드가 큐와 자동 보관 프로젝트를 바꾸기 때문이다.
3. 시험할 원본으로 프로젝트를 연 상태(자동 보관)여야 한다.
4. 실행:

```bash
open --env DADUMI_SMOKE_DIR=<시험 출력 폴더> app/src-tauri/target/release/bundle/macos/Dadumi.app
```

5. 큐의 결과는 `queue.json`(앱 데이터)에서 읽는다. 끝나면 앱을 끄고, 백업으로 앱 데이터를 되돌리고, 시험 출력을 지운다.
   지울 때는 변수를 펼친 경로가 아니라 실제 경로를 쓴다.

**시나리오** (`DADUMI_SMOKE_SCENARIO`, 기록은 `DADUMI_SMOKE_LOG` 파일에 한 줄씩. encode-optimization-plan.md 13절에서 씀).
큐에 넣을 때의 방식 선택(`chooseSpeed`)을 실제 앱 그대로 거치고, 고른 방식·선택지별 예상 시간·걸린 시간을 기록한다.

| 값 | 하는 일 |
|---|---|
| `h264` | H.264 하드웨어 출력 80초: 직접 측정 경로로 방식을 고른 뒤 둘로 나눠 / 한 번에 |
| `long` | (색 분석이 끝난 뒤) 지금 프로젝트 전체를 한 번에 / 나눠서 (같은 시점의 예상 시간으로). 첫 작업 인코딩 60초째에 80초 작업 두 개(HEVC, H.264)를 큐에 넣음 |
| `cancel` | 80초 한 번에 인코딩을 15초째 취소하고 이어서 성공하는 작업, 3회 |
| `plan` | 기기 측정이 끝나기를 기다렸다가 지금 프로젝트 전체로 방식만 고른다 (인코딩 없음) |
| `writes` | 출력 폴더 쓰기 시험 20번 (시험 파일이 남는지 확인용) |
| `relearn` | 지금 프로젝트 전체를 한 번에만 인코딩해 작업 기록을 남긴 뒤 같은 조건으로 방식을 다시 고른다 (기록이 직접 잰 값보다 우선하는지, encode-optimization-plan.md 14절) |

```bash
DADUMI_SMOKE_DIR=<출력 폴더> DADUMI_SMOKE_SCENARIO=long DADUMI_SMOKE_LOG=<기록 파일> app/src-tauri/target/release/bundle/macos/Dadumi.app/Contents/MacOS/dadumi
```

셸에서 실행 파일을 직접 띄우면 셸의 이동식 볼륨 권한을 물려받아, 화면이 잠겨 있어도 SD카드 원본을 열 수 있다 (6절).

## 6. 새 Mac에서 주의할 것

- **권한**: 서명 없이 빌드하면 임시(ad-hoc) 서명이라 macOS가 빌드마다 다른 앱으로 볼 수 있다. 화면이 잠긴 동안 새 빌드가 SD카드 원본을
  열지 못하고 "Interrupted system call"로 실패한 적이 있다 (encode-optimization-plan.md 11절 끝, 원인은 추정).
  - **고정 서명으로 빌드한다** (위 3절, README). 고정 서명한 빌드 두 개를 화면이 잠긴 채 `open`으로 띄워 SD카드 원본 확인·인코딩과 NAS 쓰기가 됐다 (encode-optimization-plan.md 16절). 서명 없는 빌드도 잠근 지 18분에는 됐으니, 11절의 실패 원인은 아직 추정이다.
  - 서명하지 않은 빌드로 화면을 못 보는 상태에서 시험해야 하면, 이미 권한이 있는 터미널에서 실행 파일을 직접 띄우면 권한을 물려받는다:
    `DADUMI_SMOKE_DIR=<폴더> app/src-tauri/target/release/bundle/macos/Dadumi.app/Contents/MacOS/dadumi`
  - `open`이나 Finder로 띄운 앱이 쓴 파일에는 macOS가 `com.apple.provenance` 확장 속성을 붙인다. SMB 볼륨에서는 그것이 `._이름` 짝 파일이 된다 (encode-optimization-plan.md 16절).
- **기기 프로필**: 첫 실행 때(또는 도움말 > 환경 점검…) 14~19초 동안 하드웨어 인코더 1·2·3개, 디코더 1·2개를 잰다.
  인코딩 중에는 재지 않는다. 다른 칩이면 고르는 나눔 수가 이 Mac(2개)과 다를 수 있다 — 그게 12절에서 확인할 것이다.
- **측정 규칙**: Dadumi가 인코딩 중이면 측정하지 않는다. 다른 하드웨어 인코딩(편집 프로그램, 화면 녹화)도 끈다
  (다른 프로세스의 인코딩과 겹치면 VideoToolbox가 느린 상태에 빠진다, 11절).
- **Claude Code**: 이 Mac의 대화 기록·메모리(`~/.claude/projects/...`)는 다른 Mac으로 오지 않는다.
  필요한 배경은 모두 `docs/`에 있다. 새 세션은 12절의 goal text로 시작한다.

## 7. 시작 확인 목록

- [ ] `xcode-select -p` 경로가 나온다
- [ ] `node -v`, `pnpm -v`, `cargo -V`, `python3 -V`, `ffmpeg -version`, `gh auth status`
- [ ] `ffmpeg -encoders`에 `hevc_videotoolbox`, `-filters`에 `libvmaf`
- [ ] `cd app && pnpm install && pnpm vitest run` — 273 통과, 건너뜀 9
- [ ] `cd app/src-tauri && cargo test` — 39 통과
- [ ] `pnpm build:app` 후 앱을 열어 환경 점검이 모두 통과하고 기기 프로필이 잡힌다
- [ ] (필요하면) 배포용 LGPL ffmpeg로 빌드해 `verify-ffmpeg.sh` 통과
