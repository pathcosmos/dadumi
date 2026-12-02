# 실행에 필요한 외부 구성요소와 설치 방식

작성일: 2026-11-26 · **[확인]** 이 Mac에서 직접 확인 / **[일반]** 문서·일반 규칙 기준 / **[미확인]**

## 1. 앱이 실행 중에 기대는 것 (전수 조사)

코드(`src-tauri/src/lib.rs`, `src/core/*`)에서 실행하는 외부 프로그램과 쓰는 라이브러리를 모두 찾았습니다. [확인]

| 구성요소 | 용도 | 지금 상태 | 사용자 설치 필요? |
|---|---|---|---|
| **ffmpeg** | 인코딩, 색 분석·썸네일, 화질(VMAF) 측정 | 앱 안에 번들 (`Contents/Resources/bin`), 없으면 Homebrew 경로로 대체 | 아니오 (번들) |
| **ffprobe** | 파일 길이·해상도·fps 읽기 | 번들 | 아니오 |
| **ffmpeg가 쓰는 라이브러리 19개** (실행 파일 2개와 합쳐 21개) | x264, x265, libvmaf, OpenSSL, libvpx, opus 등 | 이 Mac의 Homebrew에서 복사해 경로만 바꾼 것 | 아니오, 단 **macOS 26.0 이상에서만 동작** |
| libvmaf 내장 모델 | 자동 화질 분석 | 번들 라이브러리에 포함, 동작 확인(VMAF 91.8) | 아니오 |
| `/bin/sh` | 앱이 죽으면 ffmpeg를 정리하는 감시 프로세스 | macOS 기본 | 아니오 |
| `kill`, `sysctl`, `open` | 취소, 하드웨어 정보, Finder에서 보기 | macOS 기본 | 아니오 |
| VideoToolbox (하드웨어 인코더) | 기본 인코딩 방식 | macOS 기본, 기기 지원 필요 | 아니오 (HEVC가 없으면 H.264 하드웨어로, 지금의 GPL 번들에선 소프트웨어 x265도 가능) |
| WKWebView (화면·미리보기 재생) | 편집 화면, 영상 미리보기 | macOS 기본 | 아니오 |
| Node.js, pnpm, Rust, Python | 빌드할 때만 | 개발자 PC | **사용자에겐 불필요** |

**정리하면, 사용자가 따로 설치해야 하는 구성요소는 없습니다.** ffmpeg 하나만 외부 프로그램이고, 이미 앱 안에 들어 있습니다. 문제는 "설치"가 아니라 **지금 번들이 이 Mac 전용**이라는 점입니다.

## 2. 함께 처리해야 할 항목 (모듈 외)

| 항목 | 내용 | 처리 방향 |
|---|---|---|
| 번들 ffmpeg의 최소 macOS 26 | 다른(구형) Mac에서는 인코딩·분석이 실패 [확인: minos 26.0, 실행 실패는 미확인] | 배포용 ffmpeg를 낮은 최소 버전으로 직접 빌드 (3절) |
| arm64 전용 | Intel Mac 불가 [확인] | 필요하면 x86_64도 빌드해 합치기(유니버설) |
| ffmpeg 라이선스 | x264·x265 포함 → GPLv3 [확인] | GitHub 배포는 GPL 의무 이행, App Store는 LGPL 빌드 |
| 미리보기가 안 되는 형식 | 앱은 mkv, avi, mts, m2ts를 받지만, 편집 화면 재생은 WebKit이라 이 컨테이너는 재생 안 될 가능성이 높음 [일반, 실제 시험은 미확인] | 그런 파일은 ffmpeg로 가벼운 미리보기용 사본(프록시)을 만들어 재생. **구현함 (2026-11-30)**: `proxy.rs`·`core/proxy.ts`, 4K 원본도 끄는 동안 사본을 겹쳐 보여 줌 |
| 권한 | 네트워크·외장 볼륨 접근, 알림 | 첫 실행 점검 화면에서 안내 (4절). 고정 서명이면 한 번 허용으로 유지 |
| App Store 샌드박스 | `/bin/sh`, `kill`, `sysctl`, `open` 호출과 경로 접근 방식 | 네이티브 API로 교체(`kill`·`sysctl`은 libc, Finder 보기는 opener 플러그인의 "폴더에서 보기"), 감시 프로세스는 대안 필요 [미확인] |

## 3. ffmpeg를 어떻게 넣을까 — 방식 비교

| 방식 | 사용자 경험 | 장점 | 단점 | App Store |
|---|---|---|---|---|
| **A. 앱에 내장 (권장)** | 설치 단계 없음 | 오프라인 동작, 앱과 시험한 버전이 항상 같음, 다운로드 실행 파일의 보안 경고 없음 | 앱이 커짐(지금 38MB, 필요한 기능만 넣으면 줄일 수 있음) | **유일하게 가능** (앱이 실행 코드를 내려받는 것은 심사 지침 위반) [일반] |
| B. 첫 실행 때 내려받기 | 첫 실행에 "구성요소 내려받는 중…" | 앱 파일이 작음, ffmpeg만 따로 업데이트 | 인터넷 필요, 무결성 검증(SHA-256 고정)과 서명 처리 필요, 배포처 운영 | 불가 |
| C. Homebrew 사용 안내 | "터미널에서 brew install ffmpeg" 안내 | 구현 쉬움 | 일반 사용자에겐 어려움, 버전·기능 제각각 | 불가 |

### 권장: A안 — "설치 단계가 없게" 만들기

참고로 dmg에서 앱을 끌어 넣는 설치에는 "설치 중 실행되는 단계"가 아예 없습니다. 설치 중에 무언가를 하려면 `.pkg` 설치 프로그램과 설치 후 스크립트가 필요한데, 번들하면 할 일이 없고 App Store에서는 쓸 수 없습니다 [일반]. 설치할 때 무언가를 진행하는 것보다, **앱을 여는 순간 이미 다 들어 있는 것**이 가장 좋은 설치 경험입니다. 대신 배포용 ffmpeg를 제대로 만들어야 합니다.

1. **배포용 ffmpeg 직접 빌드** (GitHub Actions의 macOS 러너에서 자동화)
   - 최소 macOS를 낮게(예: 13.0), 외부 라이브러리는 정적으로 넣어 dylib 19개를 없앰
   - **처음에는 기본 구성 그대로 빌드하고, GPL 라이브러리(x264·x265)와 쓰지 않는 외부 라이브러리(SVT-AV1, dav1d, libvpx, opus, OpenSSL 등)만 뺍니다.** 받는 형식(mkv, avi, mts의 MPEG-2·AC-3·PCM 등)을 읽을 디먹서와 디코더가 그대로 남으므로 안전합니다. 필요한 것만 남기는 정리는 나중에 합니다.
   - 나중에 줄일 때 반드시 남길 것 (코드의 ffmpeg 인자에서 확인) [확인]:
     - 먹서: `mp4`(출력, 화질 샘플), `null`(1-pass 분석, 색 분석, VMAF), `image2`와 `mjpeg` 인코더(색 비교 미리보기 JPG)
     - 인코더: `hevc_videotoolbox`, `h264_videotoolbox`, `aac`
     - 필터 17종: scale, pad, setsar, fps, format, concat, setpts, lutyuv(원래 eq — 6절 참고), lut3d, signalstats, metadata, apad, afade, atrim, aresample, aformat, libvmaf
     - 그 밖에: `file`·`pipe` 프로토콜(진행률은 `pipe:1`), 파서, 비트스트림 필터, swscale, swresample, ffprobe
   - **합격 기준**: 지금은 환경변수가 있을 때만 도는 실제 영상 e2e 테스트를 CI에서 만든 바이너리로 실행해 통과해야 넣습니다.
   - 두 가지 판: **LGPL판**(App Store·기본) / **GPL판**(x265 포함, 소프트웨어 2-pass를 쓰는 GitHub 배포용). LGPL판에는 소프트웨어 인코더(x264·x265)가 없으므로 그 모드는 앱에서 숨깁니다(4절의 인코더 감지).
   - 최소 macOS를 13으로 빌드하면 앱 설정 `bundle.macOS.minimumSystemVersion`도 13.0으로 맞춥니다. 지금은 설정이 없어 앱은 10.13부터 실행된다고 표시되지만, 인코딩은 macOS 26부터 됩니다.
   - 크기는 외부 라이브러리를 빼면 지금(38MB)보다 줄어들 것으로 예상 [미확인]
2. **서명**: 번들 ffmpeg도 앱과 같은 인증서로 서명하고 hardened runtime을 켬 (공증 조건) [일반]
3. **빌드 연결**: 지금의 `scripts/bundle-ffmpeg.py`(로컬 Homebrew 복사)를 "CI에서 만든 ffmpeg를 받아 넣기"로 교체. 로컬 개발은 지금 방식 유지 가능
4. **실행 시 확인**: 아래 4절의 첫 실행 점검이 ffmpeg가 제대로 동작하는지 검사

### B안을 고르는 경우
- 앱 크기를 아주 작게 해야 할 때만. 이때는 GitHub 릴리스에 ffmpeg 압축본을 함께 올리고, 앱에 SHA-256을 고정해 내려받은 파일을 검증한 뒤 `~/Library/Application Support/Dadumi/ffmpeg/<버전>`에 둡니다. App Store판에는 쓸 수 없으므로 결국 A안도 따로 필요합니다.

## 4. "첫 실행 점검" 화면 (어느 방식이든 권장)

설치 단계 대신, 처음 실행 때(그리고 메뉴에서 언제든) 환경을 점검해 보여 주는 화면입니다.

| 점검 | 방법 | 실패 시 안내 |
|---|---|---|
| ffmpeg·ffprobe 실행 | 버전 출력 | "구성요소가 손상되었습니다. 앱을 다시 설치하세요" |
| 쓸 수 있는 인코더 | `ffmpeg -encoders`로 x265·x264·VideoToolbox 유무 확인 | 없는 인코더를 쓰는 모드(예: LGPL판의 소프트웨어 2-pass)는 숨김 |
| 하드웨어 HEVC 인코딩 | 1프레임 시험 인코딩 | H.264 하드웨어로 전환, 그것도 안 되면 GPL판은 소프트웨어 방식, LGPL판은 "이 Mac에서는 인코딩할 수 없음" 안내 |
| 화질 분석(VMAF) | 작은 시험 측정 | 자동 화질 대신 고정 비트레이트 추천 |
| 출력 폴더 쓰기·남은 용량 | 시험 파일 쓰기, 용량 조회 | 폴더 변경 안내 |
| 알림 권한 | 권한 상태 조회/요청 | 시스템 설정 안내 |
| 네트워크·외장 볼륨 | (선택) 자주 쓰는 원본 폴더 접근 시험 | 허용 방법 안내 |

이미 있는 "이 Mac" 정보(칩·코어·메모리·추천 설정)를 이 화면으로 확장하면 됩니다.

## 5. 제안 순서

1. ~~첫 실행 점검 화면~~ **구현함 (2026-11-26)**: `self_check` 명령 + `core/selfCheck.ts` + `components/SelfCheck.tsx`. 앱 시작 때 조용히 점검하고, 첫 실행이거나 실패 항목이 있으면 창을 띄움. 도움말 > 환경 점검…, 출력 설정 "이 Mac" > 환경 점검…으로 언제든 열 수 있음. 점검 결과로 추천 설정을 고치고, 이 Mac에서 쓸 수 없는 방식·코덱은 선택지에서 막고 큐 추가를 막음. 앱에서 확인한 것: 모두 정상인 경우, 번들 ffmpeg를 뺀 경우(시스템 설치본 경고). 구형 macOS·LGPL판 경우는 단위 테스트로만 확인
2. ~~배포용 ffmpeg CI 빌드~~ **구현함 (2026-11-26)**: 6절 참고. CI 첫 실행 성공 (2026-11-26)
3. ~~미리보기 불가 형식(mkv·avi·mts) 프록시 재생~~ **구현함 (2026-11-30)**: 앱 캐시에 자동으로 만드는 숨은 사본(사용자 관리 없음). 확장자로 모르는 경우는 원본을 열다 실패하면(MEDIA_ERR_SRC_NOT_SUPPORTED) 사본으로 바꿈
4. 서명·공증(가입 후) / App Store 샌드박스 대응은 그다음

## 6. 배포용 ffmpeg 빌드 (구현 결과, 2026-11-26)

### 구성
| 파일 | 역할 |
|---|---|
| `app/scripts/build-ffmpeg.sh` | 소스를 받아(SHA-256 고정) libvmaf 정적 빌드 → ffmpeg LGPL 빌드 → 검사 → `dadumi-ffmpeg-<버전>-lgpl-arm64.tar.gz`와 `.sha256` 생성. 로컬과 CI 공용 |
| `app/scripts/verify-ffmpeg.sh` | 결과물 검사: 외부 라이브러리 없음, 최소 macOS, arm64, LGPL, 앱이 쓰는 인코더·필터·먹서, 실제 인코딩(하드웨어 HEVC 10bit·H.264+AAC)·VMAF·JPG·색 분석, mkv·mts·avi·mov 디코딩 |
| `.github/workflows/ffmpeg.yml` | macos-15(Apple Silicon) 러너. 수동 실행 → 아티팩트, `ffmpeg-*` 태그 push → 같은 이름의 릴리스에 tar.gz·sha256 첨부. 러너가 가상 머신이라 하드웨어 인코더가 없을 수 있어 그 시험만 건너뜀(`ALLOW_NO_HW=1`), 실제 하드웨어 시험은 `--prebuilt`로 넣을 때 실제 Mac에서 다시 함 |
| `app/scripts/bundle-ffmpeg.py --prebuilt <tar.gz>` | 체크섬 검증 → 압축 해제(경로 탈출 차단) → 외부 의존 확인 → 서명 → `verify-ffmpeg.sh` → `resources/bin`, `resources/licenses`. 옵션 없이 실행하면 예전처럼 Homebrew 복사(로컬 개발용, GPL) |
| `tauri.conf.json` | `bundle.macOS.minimumSystemVersion` 13.0, `resources/licenses/` → 앱의 `Contents/Resources/licenses/` |

### 빌드 내용
- FFmpeg 9.0.2(공식 tarball, 릴리스 서명 확인), libvmaf 3.2.1(Homebrew와 같은 버전, 내장 모델)
- `--disable-autodetect` 후 VideoToolbox·AudioToolbox·zlib·bzlib·iconv(모두 macOS 기본)만 켬, 네트워크·avdevice·ffplay 끔
- 결과: ffmpeg·ffprobe 단일 실행 파일(시스템 라이브러리만 참조), 최소 macOS 13.0, arm64. 압축 21MB, 앱 안에서 46MB(두 실행 파일이 각각 라이브러리를 정적으로 포함). 이 Mac에서 빌드 약 1분
- 압축 안에 `LICENSE.md`(LGPL 2.1 전문 + FFmpeg LICENSE + libvmaf 라이선스)와 `BUILDINFO.txt`(소스 URL·SHA-256·configure 옵션) 포함 → 앱의 `licenses/` 폴더로 들어감

### 검증 결과 [확인]
| 항목 | 결과 |
|---|---|
| `verify-ffmpeg.sh` | 전부 통과 |
| 실제 영상 e2e (PATH 앞에 새 ffmpeg) | 렌더, 색 보정, 여러 파일 합치기+음악 교체, 자동 화질(VMAF 보정) **통과**. 소프트웨어 2-pass **실패 — 예상대로** (x265가 없어 `-preset` 옵션을 받을 인코더가 없음) |
| VMAF 일치 | 같은 4K 샘플 인코딩에 Homebrew판과 새 빌드 모두 85.066242 → 자동 화질이 고르는 값이 바뀌지 않음 |
| 앱에 넣어 실행 | 앱 실행 파일 최소 macOS 13.0, 환경 점검: ffmpeg 9.0.2-minicut(당시 이름)·하드웨어 H.265/H.264·VMAF 정상, 소프트웨어 인코더 "포함되지 않음"(2-pass 숨김) |
| CI (macos-15 러너) | [첫 실행](https://github.com/pathcosmos/dadumi/actions/runs/45804786434) 성공, 약 2분. 러너에서도 하드웨어 인코딩까지 검사 통과. 받은 결과물을 이 Mac에서 체크섬 확인·재검사 통과 |
| CI 재실행 (이름 변경 후) | [실행 45811687990](https://github.com/pathcosmos/dadumi/actions/runs/45811687990) 성공 → `dadumi-ffmpeg-9.0.2-lgpl-arm64.tar.gz`(ffmpeg 9.0.2-dadumi). 이 Mac에서 체크섬·`verify-ffmpeg.sh` 전부 통과 → 릴리스 [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1)에 올림 (아티팩트와 달리 만료 없음) |
| 구형 macOS(13~25)에서 실제 실행 | **미확인** (그런 Mac이 없음) |

### 발견: `eq` 필터는 GPL → `lutyuv`로 교체
- FFmpeg의 `eq`(대비·밝기·채도)는 GPL 코드라 LGPL 빌드에 없음. 자동 색 보정이 이 필터를 써서 그대로면 LGPL판에서 색 보정이 실패함(검사 스크립트가 잡음)
- `color.ts`의 `colorFilter`가 `eq`의 정수 계산(arm64에서 쓰는 `process_c`, 값은 float로 저장)을 LGPL인 `lutyuv` 식으로 그대로 옮김. 9가지 값 × 실제 영상 2장면에서 **`eq`와 비트 단위로 같음**을 확인 → 지금까지의 색 보정 결과가 바뀌지 않음
- 같은 이유로 GPL인 다른 필터(boxblur, hqdn3d, delogo 등)는 앞으로도 쓰지 않거나 LGPL 대체를 써야 함

### LGPL 배포 의무 (GitHub 릴리스·App Store 공통) [일반, 법률 검토 아님]
- 라이선스 전문 동봉: 앱의 `Contents/Resources/licenses/LICENSE.md` (자동으로 들어감)
- 소스 제공: `BUILDINFO.txt`의 공식 소스 URL·SHA-256과 `build-ffmpeg.sh`로 같은 바이너리를 다시 만들 수 있음. 저장소가 공개(2026-11-30)라 빌드 스크립트와 릴리스 `ffmpeg-9.0.2-1`을 누구나 받을 수 있다
- FFmpeg를 수정하지 않았고, 별도 실행 파일로 호출하므로 Dadumi 코드 자체에는 LGPL 의무가 없음
- 앱 정보나 README에 "FFmpeg(LGPL)를 사용" 표기 권장

### 쓰는 법
```bash
# 로컬 빌드 (meson, ninja, pkg-config 필요)
app/scripts/build-ffmpeg.sh app/src-tauri/target/ffmpeg-dist
# 앱에 넣기
python3 app/scripts/bundle-ffmpeg.py --prebuilt app/src-tauri/target/ffmpeg-dist/dadumi-ffmpeg-9.0.2-lgpl-arm64.tar.gz
# 올라간 릴리스에서 받기 (다른 기기에서도)
gh release download ffmpeg-9.0.2-1 -R pathcosmos/dadumi -D app/src-tauri/target/ffmpeg-dist
# 새 릴리스: 태그 push → CI가 빌드해 같은 이름의 릴리스에 올림
git tag ffmpeg-9.0.2-2 && git push origin ffmpeg-9.0.2-2
```

릴리스에 이미 파일이 있으면 CI는 덮어쓰지 않습니다(검사를 마친 파일을 직접 올린 경우 보호).

### 남은 것
- 크기 줄이기(선택): ffmpeg·ffprobe가 같은 라이브러리를 각각 품고 있음 → 공유 라이브러리 빌드로 바꾸거나 쓰지 않는 인코더·먹서를 빼면 줄어듦
- GPL판(x265 포함, 소프트웨어 2-pass용)은 만들지 않음. 필요하면 같은 스크립트에 옵션 추가
- 정식 서명(Developer ID, hardened runtime)은 가입 후
