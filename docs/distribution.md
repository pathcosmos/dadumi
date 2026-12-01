# Dadumi 배포 안내 (GitHub 릴리스 → App Store)

작성일: 2026-11-26 (2026-11-30 다시 확인, 1절과 6절) · 이 Mac에서 직접 확인한 것은 **[확인]**, 문서나 일반 규칙 기준은 **[일반]**, 확인하지 못한 것은 **[미확인]**으로 표시했습니다.

## 1. 지금 상태 (확인 결과)

| 항목 | 결과 |
|---|---|
| 릴리스 빌드 | `pnpm build:release` (LGPL ffmpeg를 넣고 검사까지): 앱 48MB, dmg 22MB [확인, 2026-11-30]. 만든 앱을 다른 Mac에서 실행해 보는 것은 아직 [미확인] |
| 서명 | ~~번들 서명이 불완전(`code has no resources but signature indicates they must be present`) → "손상된 앱"~~ → `tauri.conf.json`에 `signingIdentity: "-"`를 넣어 번들 전체를 임시 서명. `codesign --verify --deep --strict` 통과 [확인, 2026-11-30] |
| 번들 전체를 제대로 임시 서명하면 | 서명 검증 통과(손상 경고는 사라짐). 그러나 격리 표시가 붙은 상태에서 Gatekeeper는 여전히 "rejected" [확인] |
| 키체인의 인증서 | "Apple Development"뿐 (2026-11-28에 사용자 본인 것 추가, 5절) — 개발용이라 외부 배포(공증)에 못 씀. "Developer ID Application" 없음 [확인] |
| 공증 도구 | `xcrun notarytool` 있음 (계정과 인증서가 생기면 바로 사용 가능) [확인] |
| 번들 ffmpeg | 개발 빌드(`build:app`)는 Homebrew GPLv3. 배포 빌드(`build:release`)는 LGPL, 시스템 라이브러리만, 최소 macOS 13.0 [확인, 2026-11-30] |
| 배포용 ffmpeg | LGPL·macOS 13+·외부 라이브러리 없는 빌드를 만드는 스크립트와 CI 준비됨: `bundle-ffmpeg.py --prebuilt`로 넣음 (`docs/runtime-deps.md` 6절) [확인] |
| 최소 macOS | 배포 빌드는 앱·ffmpeg 모두 13.0 [확인]. 13~15에서 실제 실행은 [미확인] |
| 아키텍처 | arm64만 (Intel Mac 불가) [확인] |
| 저장소 | GitHub 저장소 `pathcosmos/dadumi`(main). 2026-11-30에 공개로 전환 [확인] |
| 설치에 필요한 것 | 사용자가 따로 설치할 구성요소 없음(ffmpeg 번들). 배포용 ffmpeg 빌드 방식은 `docs/runtime-deps.md` 참고 |
| 앱 정보 | Cargo `authors`·`description` 정리됨. 버전 0.1.0 [확인, 2026-11-30] |

## 2. GitHub 릴리스로 배포 — 가능, 단 두 가지 수준

### A안: 무료 (Apple 유료 가입 없이)
- 할 수 있음. 받은 사람이 처음 실행할 때 macOS가 막고, **시스템 설정 > 개인정보 보호 및 보안 > "그래도 열기"**를 한 번 눌러야 합니다. (최근 macOS는 우클릭 > 열기로는 우회가 안 됨 [일반])
- 필요한 것: 번들 전체 제대로 임시 서명(`codesign --force --deep -s -`), 안내 문구(README에 "처음 실행 방법").
- 한계: 빌드마다 서명이 바뀌어 네트워크 볼륨·파일 접근 권한을 업데이트할 때마다 다시 묻습니다. 일반 사용자 배포에는 불편.

### B안: 정식 (Apple Developer Program 유료 가입, 연 99달러)
- "Developer ID Application" 인증서로 서명 → Apple 공증(`notarytool submit --wait`) → 결과를 dmg에 붙임(`stapler staple`). 받은 사람은 경고 없이 바로 실행.
- 서명이 고정되므로 권한 허용이 업데이트 뒤에도 유지됩니다.
- GitHub Actions(macOS 러너)에서 인증서와 Apple ID 앱 암호를 비밀값으로 넣어 태그 푸시만으로 릴리스를 만들 수 있습니다(Tauri 공식 `tauri-action`) [일반].

### 두 안 공통으로 먼저 할 일
1. **저장소 정리**: `git init`, `.gitignore`에 `src-tauri/target/`, `src-tauri/resources/`(ffmpeg 바이너리), `node_modules/`, 상위 `sample-mov/`(9.5GB) 제외. 공개/비공개 결정.
2. **앱 정보 정리**: 제작자, 설명, 버전, 저작권 문구, 아이콘.
3. **라이선스**:
   - Dadumi 코드 자체의 라이선스를 정해야 합니다(MIT 등). ffmpeg를 별도 프로그램으로 실행하는 구조라 Dadumi 코드까지 GPL일 필요는 없다는 해석이 일반적입니다 [일반, 법률 검토는 아님].
   - 번들 ffmpeg(GPLv3)를 함께 배포하므로: GPL 전문 동봉, ffmpeg·x264·x265 해당 버전 소스(또는 정확한 소스 링크와 빌드 옵션) 제공 의무.
4. **ffmpeg 다시 빌드**(배포용): ~~지금은 macOS 26 이상 전용~~ → `app/scripts/build-ffmpeg.sh`(또는 CI)로 LGPL·macOS 13+ 빌드를 만들고 `bundle-ffmpeg.py --prebuilt`로 넣습니다. 이 경우 GPL 의무 대신 LGPL 의무(라이선스 동봉·소스 위치, 자동으로 `licenses/`에 들어감)만 남습니다. Intel 지원이 필요하면 유니버설 빌드 추가.
5. **릴리스 업로드**: `gh release create v0.1.0 Dadumi_0.1.0_aarch64.dmg` (공개 게시이므로 실행 전 확인 필요).

## 3. App Store 배포 — 가능하지만 추가 작업이 큼

| 요건 | Dadumi에 미치는 영향 |
|---|---|
| Apple Developer Program 가입, "Apple Distribution"·"Mac Installer Distribution" 인증서, 프로비저닝 프로파일, App Store Connect 앱 등록, 심사 | 필수 [일반] |
| **App Sandbox 필수** | 사용자가 고른 파일만 접근 가능. 다시 켰을 때 예전 경로(자동 보관된 프로젝트의 원본, 외장·네트워크 볼륨)를 열려면 **보안 범위 북마크** 저장이 필요 → 프로젝트·자동 보관 구조 수정 필요 |
| 출력 폴더 | `~/Movies/Dadumi`은 Movies 폴더 접근 권한(entitlement)으로 가능, 그 밖의 폴더는 사용자가 고른 폴더 + 북마크 |
| 번들 ffmpeg 실행 | 앱 안의 실행 파일은 샌드박스 상속(inherit) 권한으로 서명하면 실행 가능 [일반]. `/bin/sh` 감시 프로세스, `kill`, `open -R`, `sysctl` 호출은 샌드박스에서 동작 여부 확인 필요 → 일부는 네이티브 API로 교체해야 할 수 있음 [미확인] |
| **GPL ffmpeg** | App Store 이용 조건과 GPL이 충돌한다는 것이 일반적인 해석(과거 VLC 사례). → x264·x265를 뺀 **LGPL ffmpeg**로 다시 빌드해야 함. 기본 경로(VideoToolbox 하드웨어 인코딩)는 그대로 가능하지만, "소프트웨어 2-pass(x265)" 모드는 빼거나 다른 방식으로 대체 [일반, 법률 검토는 아님] |
| 개인정보 매니페스트 | 파일 시각·디스크 용량·UserDefaults 같은 API 사용 이유 신고(PrivacyInfo.xcprivacy) [일반] |

## 4. 권장 순서

1. 저장소 정리 + 라이선스 결정 + 앱 정보 정리 (가입 없이 가능)
2. A안으로 비공개 GitHub 릴리스를 먼저 만들어 다른 Mac에서 설치·실행 시험 (가입 없이 가능)
3. 계속 배포할 계획이면 Apple Developer Program 가입 → B안(공증)으로 공개 릴리스
4. App Store는 샌드박스 대응(북마크)과 LGPL ffmpeg 전환을 끝낸 뒤 별도 단계로

## 5. Apple 인증서 관련 정리

- **내 Mac에서만 쓰면서 권한 질문만 없애기 (적용함, 2026-11-28)**: 가입 불필요. Xcode > Settings > Accounts에서 자기 Apple ID(무료)로
  "Apple Development" 인증서를 만들고, `APPLE_SIGNING_IDENTITY=<SHA-1>`로 빌드한다 (README 빌드 절). 앱과 번들 ffmpeg·dylib가 같은 인증서로 서명되고
  지정 요구 사항이 `identifier "com.pathcosmos.dadumi" and anchor apple generic and certificate leaf[subject.CN] = "Apple Development: …"`가 되어
  다시 빌드해도(코드 해시가 달라도) 같은 앱으로 인식된다. 확인 결과는 encode-optimization-plan.md 16절.
  키체인 접근의 자체 서명 인증서도 되지만 macOS가 덜 신뢰해 Apple Development 쪽을 권장한다.
  `APPLE_SIGNING_IDENTITY`가 있으면 Tauri가 hardened runtime(`flags=runtime`)으로 서명한다. 번들 ffmpeg는 runtime 없이 같은 인증서로 서명한다.
- **키체인의 다른 Apple Development 인증서**: 다른 개발자 계정(팀 ID가 다름)의 것이라 쓰지 않는다. 외부 배포(공증)나 App Store에는 Apple Development 인증서를 쓸 수 없다.
- **배포(GitHub 정식, App Store)**: 본인(또는 회사) 명의 Apple Developer Program 가입 필요. 개인은 2단계 인증이 켜진 Apple ID로 가입, 회사는 D-U-N-S 번호 필요 [일반].

## 6. 2026-11-30 배포 전 점검 (GitHub 릴리스)

**배포를 막던 것과 고친 것**

| 문제 | 조치 |
|---|---|
| 기본 빌드의 번들 서명이 깨져 받은 사람에게 "손상된 앱"으로 나옴 | `signingIdentity: "-"`로 번들 전체 임시 서명. `APPLE_SIGNING_IDENTITY`가 있으면 그 인증서가 우선 |
| `build:app`은 GPL·macOS 26 이상용 ffmpeg를 넣어, 그대로 올리면 라이선스·호환성 문제 | `pnpm build:release` 추가: LGPL ffmpeg를 넣고 따로 빌드한 뒤 서명·라이선스·최소 macOS를 검사, 개발용 ffmpeg는 되돌림 |
| 로컬에서 dmg 만들기가 Finder AppleScript 단계에서 실패 | `build:release`가 `CI=true`로 Finder 창 꾸미기를 건너뜀 |

**보안 점검**

- **고침 (중간)**: 조작한 `.dadumi` 파일의 클립 `fpsExpr`가 ffmpeg 필터 그래프 `fps=…`에 그대로 들어가, 다른 필터(예: `metadata=…:file=<경로>`로 파일 쓰기)를 덧붙일 수 있었다.
  → `safeFpsExpr`로 숫자 모양(`60000/1001`)만 받고(`parseProject`, `normFilter` 둘 다), 프로젝트·저장된 설정·프리셋의 설정은 `sanitizeSettings`로 타입과 허용 값을 검사한다. 원본 경로는 절대 경로만 받는다(`http:`·`concat:` 같은 ffmpeg 프로토콜 주소 차단).
- **문제없음**: 화면에 HTML을 그대로 넣는 곳(`innerHTML`, `eval`)과 외부 URL 없음. 파일 삭제·임시 파일·프로젝트 저장 명령은 경로·확장자 검사. 감시 셸 스크립트는 인자를 따로 넘김. concat 목록·LUT 경로·출력 파일명은 이스케이프 또는 정리. git 전체 기록에 키·인증서·비밀번호 없음.
- **보강하면 좋은 것 (낮음)**: `csp: null`과 asset 범위 `"/**"`. 외부 콘텐츠를 읽지 않아 지금은 위험이 낮지만, 화면이 뚫리면 `run_ffmpeg`로 아무 인자나 실행할 수 있는 구조라 좁히는 게 좋다. 검증용 `DADUMI_SMOKE_*` 훅은 환경변수가 있을 때만 동작한다.

**라이선스**: Dadumi 코드는 MIT(2026-11-30, 루트 `LICENSE`, `Cargo.toml`·`package.json`의 license). 번들 ffmpeg는 LGPL로 따로. 저장소를 공개해(2026-11-30) 번들의 `BUILDINFO.txt`가 가리키는 ffmpeg 빌드 스크립트도 누구나 볼 수 있다. 앱은 arm64 전용이다.

## 7. Developer ID 서명과 공증 (2026-11-30)

`pnpm build:release`가 `APPLE_SIGNING_IDENTITY`의 인증서 종류를 보고 다르게 동작한다 (사용법은 README 빌드 절).

| 인증서 | 하는 일 | 받은 사람 |
|---|---|---|
| 없음 | 번들 전체 임시 서명 | 처음 한 번 "그래도 열기" |
| Apple Development | 그 인증서로 서명, 개발용이라는 주의 출력 | 다른 Mac에서는 Gatekeeper가 막음 (내 Mac 시험용) |
| Developer ID Application | 서명 + 공증 + dmg에 결과 붙이기 + Gatekeeper 확인 | 경고 없이 열림 |

- **공증 조건 맞추기**: Tauri는 앱 실행 파일을 hardened runtime으로 서명하지만 `--timestamp`는 넘기지 않고 codesign 기본 동작에 맡긴다. Apple Development 서명에는 타임스탬프가 붙지 않았고 [확인], Developer ID 서명에는 `--timestamp` 없이도 붙는다 [확인, 2026-11-30, 작은 실행 파일로 시험]. 빠지면 아래 검사가 "보안 타임스탬프 없음"으로 멈춘다. 번들 ffmpeg·ffprobe는 지금까지 runtime 없이 서명했으므로, `bundle-ffmpeg.py --prebuilt`가 인증서로 서명할 때 `--options runtime --timestamp`를 넣게 했다. `build:release`는 Developer ID일 때 앱·ffmpeg·ffprobe 셋 다 Developer ID 서명·runtime·타임스탬프가 있는지 검사한다.
- **hardened runtime ffmpeg 동작**: Apple Development 인증서로 runtime·타임스탬프를 넣어 서명한 LGPL ffmpeg가 `verify-ffmpeg.sh`(하드웨어 HEVC·H.264 인코딩, VMAF, 디코딩)를 통과 [확인]. 앱에 엔타이틀먼트는 넣지 않았다.
- **무엇을 공증하나**: dmg 하나를 서명해 제출하고 dmg에 결과를 붙인다(제출 1번). 안의 앱도 같은 공증에 포함되지만 앱 자체에는 결과가 붙지 않아, 앱을 꺼낸 뒤 처음 실행할 때 Gatekeeper가 온라인으로 확인한다 [일반].
- **공증 계정**: 키체인 프로필(`notarytool store-credentials`)만 쓴다. Apple ID 암호를 환경변수로 넘기는 Tauri 자체 공증(`APPLE_ID`·`APPLE_PASSWORD`)은 쓰지 않는다.
- **인증서**: Developer ID Application 인증서는 계정 소유자만 만들 수 있다(Xcode에서 Admin 역할로 만들면 "This operation can only be performed by the Account Holder"). 키체인 접근(최근 macOS에서는 숨김: `/System/Library/CoreServices/Applications/Keychain Access.app`) > 인증서 지원 > 인증 기관에서 인증서 요청으로 CSR을 만들고, developer.apple.com에서 받은 인증서를 같은 Mac에 넣었다 [확인, 2026-11-30]. 이 인증서로 hardened runtime·타임스탬프 서명 성공 [확인].
- **공증 계정**: `notarytool store-credentials dadumi`가 처음에 401(Invalid credentials)로 실패했다가, appleid.apple.com에서 만든 앱 암호로 다시 해서 저장됐다 [확인].
- **첫 공증 (2026-11-30)**: `APPLE_SIGNING_IDENTITY=<Developer ID> pnpm build:release`로 서명·공증·staple까지 통과 (제출 ID 34dd8b4b-d9ab-4cfc-a47f-c4ecdfb9c7c0). 격리 표시를 붙인 dmg 복사본과 그 안의 앱 모두 `spctl` 결과 "accepted, source=Notarized Developer ID" [확인].

## 8. 릴리스 기록

| 버전 | 날짜 | 기준 커밋 | 파일 | 서명 |
|---|---|---|---|---|
| [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0) | 2026-11-30 | `54c5d50` (PR #10 브랜치 끝, 앱 코드는 main과 같음) | `Dadumi_0.1.0_aarch64.dmg` 23MB, sha256 `f671389d…c94c142` | Developer ID + 공증 |
| [v0.1.1](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.1) | 2026-11-30 | 이 기록을 합친 main 커밋 (빌드는 `a18d647`, 앱 코드 같음) | `Dadumi_0.1.1_aarch64.dmg` 23MB, sha256 `d5f6790f…5df78305` | Developer ID + 공증 (제출 ID fcf1c71d-…), 격리 표시 복사본 Gatekeeper 통과 |
| [v0.1.2](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.2) | 2026-12-01 | 이 기록을 합친 main 커밋 (빌드는 `aa8e4c9`, 앱 코드 같음) | `Dadumi_0.1.2_aarch64.dmg` 24MB, sha256 `741fdb85…c49d717c` | Developer ID + 공증 (제출 ID 2ac4f1d1-…), 격리 표시 복사본 Gatekeeper 통과 |
| [v0.1.3](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.3) | 2026-12-01 | `dc0933f` (태그가 빌드한 커밋을 가리킴) | `Dadumi_0.1.3_aarch64.dmg` 25MB, sha256 `ebcbf7d5…8061e898`. 자동 업데이트 파일 `Dadumi_0.1.3_aarch64.app.tar.gz`·`.sig`·`latest.json` | Developer ID + 공증 (dmg 제출 ID b6a7a630-…, 앱 제출 ID 0898599d-…), 업데이트 묶음 안의 앱도 격리 표시를 붙여 Gatekeeper 통과 |
| [v0.1.4](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.4) | 2026-12-02 | `0e7eda0` (태그가 빌드한 커밋을 가리킴) | `Dadumi_0.1.4_aarch64.dmg` 25MB, sha256 `69200c23…aa63666e`. 자동 업데이트 파일 `Dadumi_0.1.4_aarch64.app.tar.gz`·`.sig`·`latest.json` | Developer ID + 공증 (dmg 제출 ID 592b534a-…, 앱 제출 ID bf69bfe1-…), 격리 표시를 붙인 dmg와 업데이트 묶음 안의 앱 모두 Gatekeeper 통과 |
| [v0.1.5](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.5) | 2026-12-02 | `8c11e93` (태그가 빌드한 커밋을 가리킴) | `Dadumi_0.1.5_aarch64.dmg` 25MB, sha256 `33b1554d…29a5a78f7`. 자동 업데이트 파일 `Dadumi_0.1.5_aarch64.app.tar.gz`·`.sig`·`latest.json` | Developer ID + 공증 (dmg 제출 ID 0032df4e-…, 앱 제출 ID c8c22fd5-…), 격리 표시를 붙인 dmg와 업데이트 묶음 안의 앱 모두 Gatekeeper 통과 |

- v0.1.1: 처음 설치할 때의 권한 안내(PR #12).
- v0.1.2: 미리보기·썸네일을 읽는 중 WebKit이 요청을 멈추면 앱이 꺼지던 문제(릴리스 빌드의 `panic = "abort"`, PR #20). `open`·이중 클릭으로 파일 받기, 경로만 적은 `.dadumi` 열기, AI 에이전트 안내(PR #21). 실행 파일이 5.3MB → 6.9MB (unwind 표).
- v0.1.3: 자동 업데이트(PR #25, 10절)가 들어간 첫 버전, AI 에이전트용 MCP 서버(PR #24). 업데이트 서명을 앱의 공개 키(D553837E…)와 `minisign-verify`로 따로 검증 [확인]. `releases/latest/download/latest.json`이 0.1.3을 가리키고 올린 파일과 같음 [확인]. 0.1.2 이하는 dmg로 한 번 설치해야 하므로, 실제 자동 업데이트는 다음 릴리스부터 [미확인].
- v0.1.4: 정확한 시각 입력·숫자 칸(PR #26), 메뉴 이름과 접근성 트리(PR #28), MCP 도구 추가와 "AI 에이전트 조작 중" 표시(PR #29). 정보 창이 실행 중인 바이너리의 버전과 개발자 연락처를 보여 줌 (번들 Info.plist에 맡기면, 같은 앱 ID의 옛 복사본·켜 둔 채 바꾼 앱에서 옛 번호가 보일 수 있었다). 업데이트 서명에 `version:0.1.4` [확인]. 0.1.3에서 자동 업데이트로 받는 첫 릴리스 [미확인 — 공개 뒤 확인].
- v0.1.5: 업데이트 메뉴(PR #32)가 들어간 첫 버전. 켤 때 업데이트 창 대신 창 위쪽 가운데에 알림을 띄우고, 설치는 업데이트 메뉴로만. 업데이트 서명에 `version:0.1.5` [확인]. `releases/latest/download/latest.json`과 업데이트 묶음이 올린 파일과 같음 [확인]. 0.1.3·0.1.4는 옛 방식(켤 때 업데이트 창)으로 이 버전을 받고, 메뉴 방식으로 받는 것은 다음 릴리스부터 [미확인].
- 2026-11-30에 저장소를 공개로 바꿔, 로그인 없이 릴리스를 받을 수 있다 (확인: 최신 릴리스 페이지와 파일 내려받기).
- 다른 Mac에서 설치·실행·인코딩까지 해 보는 것은 아직 [미확인].

## 9. 처음 설치할 때의 권한 (2026-11-30 점검과 수정)

- **쓰는 권한**: 파일 및 폴더(데스크탑·문서·다운로드, 이동식 볼륨, 네트워크 볼륨)만. 전체 디스크 접근·사진·카메라·마이크·화면 기록·로컬 네트워크·자동화는 쓰지 않는다 [코드 확인]. 엔타이틀먼트 없이 hardened runtime으로 동작한다.
- **사용자가 고른 파일**(열기 창, 끌어 놓기)은 macOS가 허용한 것으로 보지만, 실제로 읽는 ffprobe·ffmpeg(자식 프로세스)에도 그대로 적용되는지는 [미확인]. 앱이 스스로 여는 경로(시작할 때 자동 보관 프로젝트 복원, 필름스트립·파형, 출력 폴더 쓰기 시험, 큐 재개)는 처음 열 때 macOS가 묻는다.
- **고친 것**: Info.plist에 폴더·볼륨 접근 이유 5개 키(영어)와 16개 언어 `InfoPlist.strings`(`app/src-tauri/lproj/`, 번들 `Contents/Resources/<언어>.lproj/`). "Operation not permitted"(os error 1) 오류에 시스템 설정 > 파일 및 폴더 안내와 "설정 열기" 버튼(`PermissionHint`, `open_privacy_settings`). 시작할 때의 자동 점검은 보호된 출력 폴더를 건드리지 않음(`isProtectedPath`). `paths_exist`가 권한 거부를 "없음"으로 보지 않음. 연결되지 않은 `/Volumes/…` 출력 폴더는 "드라이브가 연결되어 있지 않습니다". 알림 플러그인은 macOS에서 늘 "허용"이라고 답하므로(`tauri-plugin-notification` desktop.rs) 환경 점검의 알림 항목은 시스템 설정 안내(info)로.
- **업데이트**: 배포 앱의 지정 요구 사항은 `identifier "com.pathcosmos.dadumi" and anchor apple generic and … certificate leaf[subject.OU] = R4DW6S5WZ7` [확인] → 같은 팀으로 서명하는 한 허용이 유지된다. 개발 빌드(Apple Development·임시 서명)는 같은 번들 ID라 이 Mac에서 번갈아 실행하면 다시 물을 수 있다.
- **새 Mac·새 사용자 계정에서 확인할 것** [미확인]: 다운로드·문서 폴더에서 고른 파일을 ffprobe가 읽을 때 묻는지, SD·NAS 허용 창이 언제 어떤 이름으로 뜨는지(이유 문구가 보이는지), 거부 뒤 "설정 열기" 버튼, 첫 알림, dmg에서 바로 실행.


## 10. 업데이트 (2026-12-01, 메뉴 방식 2026-12-02)

설치된 앱이 새 릴리스를 감지해 알리고, 사용자가 메뉴에서 고르면 내려받아 앱을 바꾼 뒤 다시 시작한다. Tauri 공식 플러그인 `tauri-plugin-updater`·`tauri-plugin-process`.

**동작**
- 업데이트는 **업데이트** 메뉴(앱 메뉴 막대, 보기와 윈도우 사이)로만 받는다. 저절로 내려받거나 설치하지 않는다 (2026-12-02 변경. 0.1.3·0.1.4는 켤 때 업데이트 창을 바로 띄우고 켜 둔 동안 12시간마다 다시 확인했다).
  - **업데이트 확인…**: `https://github.com/pathcosmos/dadumi/releases/latest/download/latest.json`을 확인하고 결과(최신·새 버전·실패)를 창으로 보여 준다.
  - **Dadumi <버전> 설치…**: 켤 때 새 버전을 찾았을 때만 맨 위에 생긴다. 누르면 다시 확인해서 업데이트 창을 연다.
  - **다운로드 페이지 열기**: 릴리스 페이지.
- 켤 때(8초 뒤) 한 번만 조용히 확인한다. 새 버전이면 창 위쪽 가운데에 작업을 막지 않는 알림("새 버전이 나왔습니다 · 업데이트 메뉴에서 설치할 수 있습니다", **자세히 보기**·닫기)을 띄우고 메뉴에 설치 항목을 더한다. 켜 둔 동안에는 다시 확인하지 않는다. 개발 실행(`pnpm tauri dev`)에서는 확인하지 않는다.
- 업데이트 창: 지금 버전 → 새 버전, 그 언어의 릴리스 노트(요약·바뀐 점), **지금 업데이트 / 나중에 / 이 버전 건너뛰기**. 건너뛴 버전은 켤 때 알리지 않는다(메뉴의 설치 항목과 메뉴로 확인한 결과에는 보인다).
- 인코딩 중이거나 큐에 넣는 중이면 설치 버튼을 막는다(다시 시작하면 작업이 끊김). 다시 시작한 뒤에는 자동 보관된 프로젝트와 큐가 그대로 열린다.
- 실패하면 원문 오류와 **다운로드 페이지 열기 / 다시 시도**. dmg 안에서 바로 실행 중(읽기 전용)이거나 앱 폴더에 쓸 권한이 없으면 고치는 방법을 안내한다. 관리자 권한이 필요한 위치면 플러그인이 macOS 관리자 암호 창을 띄운다.
- 지원하지 않는 것: 0.1.2 이하에는 이 기능이 없어, 이 기능이 들어간 첫 버전은 dmg로 한 번 직접 설치해야 한다.

**보안**
- 업데이트 파일(`.app.tar.gz`)은 Tauri 업데이트 키(minisign, Apple 인증서와 별개)로 서명하고, 앱에 넣은 공개 키(`tauri.conf.json` `plugins.updater.pubkey`)로 검증한다. 검증에 실패하면 설치하지 않는다 [확인: 바꾼 파일은 "The signature verification failed"로 거절].
- `requireSignedVersion: true`: 서명에 버전을 넣어(`tauri signer sign --app-version`), `latest.json`의 버전과 다르면 거절한다. 옛 릴리스 파일을 새 버전인 것처럼 내놓는 되돌리기를 막는다.
- 업데이트로 받은 앱도 Developer ID 서명·공증·staple 상태여서, 같은 팀 ID로 서명하는 한 파일·폴더 허용이 유지된다(9절).
- **키를 잃으면 설치된 앱에 업데이트를 보낼 수 없다** (다시 dmg로 설치하게 해야 함). 비공개 키 `~/.tauri/dadumi-updater.key`와 암호를 따로 백업한다.

**릴리스 만들기** (`pnpm build:release`, Developer ID일 때)
1. 빌드 전에 업데이트 키와 암호로 시험 서명을 해서, 그 키가 앱의 공개 키와 짝인지 확인한다(짝이 아니면 몇 분 빌드하기 전에 멈춤).
2. dmg 공증(지금과 같음) → 앱을 따로 zip으로 공증하고 앱에 staple → `Dadumi_<버전>_aarch64.app.tar.gz`(맨 위에 `Dadumi.app`) → 서명(`.sig`) → `latest.json`. 공증 제출이 두 번이 된다.
3. `latest.json`의 `notes`는 영어, `notes_i18n`은 `docs/release-notes/v<버전>.md`에서 언어마다 요약과 바뀐 점(설치·요구 사항 앞까지)을 뽑은 것. 앱은 `Update.rawJson`에서 지금 언어 → (번체면 간체) → 영어 순으로 고른다.
4. 결과는 `release/bundle/updater/`. dmg·`.sha256`과 함께 릴리스에 올린다(스크립트가 `gh release create` 명령을 출력). 최신(Latest) 릴리스여야 `releases/latest/download/latest.json`이 그 파일을 가리킨다. 프리릴리스로 올리면 업데이트되지 않는다.
5. 키 암호: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` → 키체인 항목 `dadumi-updater`(`security add-generic-password -s dadumi-updater -a dadumi -w`) → 물어봄. 업데이트 파일을 빼려면 `--no-updater`(설치된 앱은 그 버전을 받지 못함).

**시험 (2026-12-01)**: 업데이트 주소를 로컬 서버로 바꾼 디버그 빌드(0.1.1)를 실행 → 8초 뒤 업데이트 창이 한국어 노트와 함께 뜸 → **지금 업데이트** → 앱 묶음이 0.1.2로 바뀌고 서명 검증 통과, 같은 경로에서 다시 실행됨 [확인]. 내용을 바꾼 tar.gz는 서명 검증 실패로 거절되고 앱은 그대로 [확인]. 공증된 실제 릴리스로 하는 첫 업데이트는 [미확인].
