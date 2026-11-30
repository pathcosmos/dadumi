# Dadumi 배포 안내 (GitHub 릴리스 → App Store)

작성일: 2026-11-26 · 이 Mac에서 직접 확인한 것은 **[확인]**, 문서나 일반 규칙 기준은 **[일반]**, 확인하지 못한 것은 **[미확인]**으로 표시했습니다.

## 1. 지금 상태 (확인 결과)

| 항목 | 결과 |
|---|---|
| 릴리스 빌드 | `pnpm tauri build --bundles app,dmg` 성공. 앱 42MB, dmg 18MB, 실행 정상 [확인] |
| 서명 | 임시(ad-hoc) 서명, 그마저 번들 서명이 불완전(`code has no resources but signature indicates they must be present`) → 받은 사람에게 "손상된 앱"으로 보일 수 있음 [확인] |
| 번들 전체를 제대로 임시 서명하면 | 서명 검증 통과(손상 경고는 사라짐). 그러나 격리 표시가 붙은 상태에서 Gatekeeper는 여전히 "rejected" [확인] |
| 키체인의 인증서 | "Apple Development"뿐 (2026-11-28에 사용자 본인 것 추가, 5절) — 개발용이라 외부 배포(공증)에 못 씀. "Developer ID Application" 없음 [확인] |
| 공증 도구 | `xcrun notarytool` 있음 (계정과 인증서가 생기면 바로 사용 가능) [확인] |
| 번들 ffmpeg | `--enable-gpl --enable-version3`, libx264·libx265 포함 → GPLv3 바이너리 [확인] |
| 배포용 ffmpeg | LGPL·macOS 13+·외부 라이브러리 없는 빌드를 만드는 스크립트와 CI 준비됨: `bundle-ffmpeg.py --prebuilt`로 넣음 (`docs/runtime-deps.md` 6절) [확인] |
| 최소 macOS | 번들 ffmpeg와 라이브러리가 macOS 26.0 이상용(Homebrew 빌드). 앱 표시는 10.13 → 26 미만 Mac에서는 인코딩 실패 예상 [확인 / 실제 구형 OS 실행은 미확인] |
| 아키텍처 | arm64만 (Intel Mac 불가) [확인] |
| 저장소 | 비공개 GitHub 저장소 `dadumi`(main, 이전 이름 dadumi)로 올림 [확인] |
| 설치에 필요한 것 | 사용자가 따로 설치할 구성요소 없음(ffmpeg 번들). 배포용 ffmpeg 빌드 방식은 `docs/runtime-deps.md` 참고 |
| 앱 정보 | Cargo `authors = ["you"]`, `description = "A Tauri App"` 그대로 [확인] |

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
