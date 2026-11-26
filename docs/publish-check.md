# GitHub 공개 업로드 점검 (MiniCut)

작성일: 2026-11-26 · 아직 아무것도 업로드하지 않음

## 1. 결론

**지금 상태로 공개해도 비밀값 유출 위험은 없습니다.** 다만 올리기 전에 아래 "꼭 할 것" 4가지를 권장합니다. 대부분 30분 안쪽의 정리 작업입니다.

## 2. 무엇이 올라가나

| 대상 | 크기 | 처리 |
|---|---|---|
| 소스·설정·문서 85개 파일 | 수백 KB | 올림 |
| `sample-mov/` 개인 촬영 원본 | 8.9GB | **제외** (개인 영상, GitHub 100MB 파일 제한도 넘음) |
| `app/src-tauri/target/` 빌드 결과 | 7.3GB | **제외** |
| `app/src-tauri/resources/` 번들 ffmpeg 바이너리 | 38MB | **제외** (GPL 바이너리, 빌드 때 스크립트로 생성) |
| `app/node_modules/`, `app/dist/`, `src-tauri/gen/` | 98MB 등 | **제외** (설치·빌드로 생성) |

## 3. 비밀값·개인정보 스캔 (올라갈 85개 파일)

| 항목 | 결과 |
|---|---|
| API 키·토큰·개인키·비밀번호 | 없음 |
| 홈 폴더 경로(`/Users/…`), NAS 주소·볼륨 이름, 작업용 임시 경로 | 없음 |
| GitHub 계정명, Apple 팀 ID, 이메일 | 없음 |
| 로컬 사용자명 | 앱 식별자 `com.lanco.minicut` 1곳 |
| 개인 촬영 단서 | 테스트 예시 이름("제주 1일차", "파리")과 예시 파일명 `VID_20261004_142213_036.mp4` — 민감하지 않음 |
| 계획서 내용 | 기존 Resolve 렌더 통계(83개 중 72개…), 측정 수치 — 민감하지 않음 |

**커밋 작성자 정보**: git 이메일이 개인 Gmail 주소로 설정되어 있어 **공개 커밋마다 그대로 노출됩니다.** GitHub의 noreply 주소(`아이디+계정@users.noreply.github.com`)를 이 저장소에만 설정하는 것을 권장합니다. (GitHub 프로필 메일 공개 설정은 현재 "공개")

## 4. 라이선스

| 대상 | 결과 |
|---|---|
| Rust 의존성 490개 | MIT / Apache-2.0 / MPL-2.0 / Unicode / BSD / Zlib 등 허용형만, GPL 없음 |
| npm 의존성 (앱 포함분 7개, 개발용 포함 전체) | MIT / Apache-2.0, GPL 없음 |
| 저장소에 ffmpeg 바이너리 | 없음 (제외 대상) → **소스 저장소 자체는 GPL 의무 없음** |
| MiniCut 코드 라이선스 | **미지정** (`Cargo.toml`, `package.json`에 없음, LICENSE 파일 없음) → 정하지 않으면 공개해도 남이 쓸 권리가 없는 "모든 권리 보유" 상태 |
| 나중에 릴리스(dmg)를 올릴 때 | 번들 ffmpeg가 GPLv3라 그때는 GPL 전문 동봉·소스 제공 필요 (`docs/distribution.md` 참고) |

## 5. 이름·상표 관련

- 저장소 폴더 이름이 `davinci-resolve-minimal-rea`입니다. **"DaVinci Resolve"는 Blackmagic Design의 상표라 저장소 이름에 쓰지 않는 것이 안전합니다.** 문서에서 "Resolve 작업을 대체"처럼 설명으로 언급하는 것은 일반적으로 허용되는 범위로 보지만, README에 "Blackmagic Design 및 DaVinci Resolve와 무관함" 문구를 두는 것을 권장합니다 [일반, 법률 검토 아님].
- GitHub 계정에 `minicut` 저장소는 아직 없음 → 이름 사용 가능.
- "MiniCut" 자체의 상표·중복 조사: 별도 정리(아래 6절).

## 6. MiniCut 상표·이름 조사

(조사 결과를 아래에 추가)

## 7. 올리기 전에 꼭 할 것

1. `.gitignore` 정리 (2절의 제외 대상 + `.DS_Store`)
2. 커밋 이메일을 GitHub noreply로 (이 저장소만)
3. 라이선스 결정 후 LICENSE 추가 (예: MIT — 소스만 올리므로 무난)
4. 앱 메타데이터·README 정리: `Cargo.toml`의 `name = "app"`, `description = "A Tauri App"`, `authors = ["you"]`, `package.json`의 `"name": "app"`, `app/README.md`가 Tauri 템플릿 문구 그대로

## 8. 하면 좋은 것

- 앱 식별자 `com.lanco.minicut` → 공개용으로 바꿀지 결정 (예: `io.github.<계정>.minicut`). 바꾸면 앱 데이터 폴더가 달라져 기존 큐·자동 보관이 새로 시작됨
- 저장소 이름에서 DaVinci Resolve 제거 (예: `minicut`)
- 기본 Tauri 아이콘 → 자체 아이콘 (브랜딩)
- README: 무엇을 하는지, 설치·빌드 방법(`pnpm install`, `python3 scripts/bundle-ffmpeg.py`, `pnpm tauri build`), Apple Silicon·macOS 요건, ffmpeg 라이선스 안내, Resolve와 무관 문구
- 테스트 예시의 "제주 1일차"·"파리"는 그대로 두어도 무방
