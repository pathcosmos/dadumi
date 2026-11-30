# GitHub 공개 업로드 점검 (Dadumi, 이전 이름 MiniCut)

> **2026-11-26 이름 변경**: 6절 조사 결과에 따라 앱 이름을 **Dadumi(다듬이)**, 식별자를 `com.pathcosmos.dadumi`, 저장소를 `pathcosmos/dadumi`로 바꿨다. 아래 1~5절과 6절은 MiniCut 시절의 점검 기록이다.

작성일: 2026-11-26 · 이후 비공개 저장소 `minicut`(main)로 올림. **2026-11-30 `pathcosmos/dadumi`를 공개로 전환** (전환 전 다시 점검한 결과는 distribution.md 6·9절과 같은 날의 점검: 비밀값 없음, 커밋 작성자에 개인 메일·컴퓨터 이름이 남아 있음, LICENSE 없음)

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
- GitHub 계정의 `minicut` 저장소는 비공개로 만들어 둠.
- "MiniCut" 자체의 상표·중복 조사: 별도 정리(아래 6절).

## 6. MiniCut 상표·이름 조사

조사일 2026-11-26 · 정보 조사이며 법률 자문 아님. 상업 출시 전에는 변리사의 9류(소프트웨어)·42류(SaaS) 검토를 권장.

**결론: GitHub 프로젝트 이름으로는 쓸 수 있지만(위험 낮음~중간), App Store 상업 브랜드로는 권하지 않음(위험 중간~높음).**

#### 상표 (KIPRIS · USPTO · TMview · WIPO 직접 조회)
| 지역 | 결과 |
|---|---|
| 한국 (KIPRIS) | 9·42류 "MINICUT" 없음. 의약품(5류) 출원 1건, 모발이식(44류) 거절 등 무관 |
| 미국 (USPTO) | 살아 있는 것은 밀링 커터(7류, 공구 회사)뿐. 소프트웨어(9류) "MINI-CUT"은 소멸 |
| EU (TMview 기준) | 없음 |
| **아르헨티나** | **9류 소프트웨어 "MINICUT" 등록 (2026-09)** — 같은 이름의 유일한 살아 있는 소프트웨어 상표. 그 지역 판매 시 검토 필요 |
| 중국 | 41류(영상 제작) 1건, 효력 불명확 |
| 비슷한 철자 "minicute" | 9류 등록이지만 하드웨어만 지정 |

#### 같은 이름의 제품 (실무상 더 큰 문제)
- **GitHub `fwcd/mini-cut`**: "macOS·iOS용 작은 영상 편집기"(GPL-3.0, WWDC 2021 수상작, 2022년 이후 갱신 없음) → 이름·플랫폼·기능이 그대로 겹침
- GitHub에 "minicut" 이름의 개인 영상 편집기 저장소가 약 50개 (대부분 2026년)
- **App Store에 "MiniCut" 앱이 이미 있음** (휴대폰 보호필름 인쇄 도구, Apple Silicon Mac에서도 실행 가능 표시) → App Store는 같은 앱 이름을 막는다는 개발자 포럼 보고가 있어 이름 확보가 어려울 가능성 큼 [미확인: 실제 등록 시도 안 함]
- Mac App Store·Google Play(한국)에 정확히 같은 이름은 없음

#### 도메인·계정
| 항목 | 상태 |
|---|---|
| minicut.com | 공구 회사 사용 중 |
| minicut.app | 다른 사람이 등록("Launching Soon" 페이지) |
| minicut.kr | 개인이 등록 (2026-08) |
| minicut.io · .net · .co.kr | whois 결과 없음 → 비어 있을 가능성 (구매 가능 여부는 미확인) |
| GitHub 사용자/조직 `minicut` | 비어 있음 |

#### "MiniCut"이라는 말 자체
"Mini + Cut"은 기능을 그대로 설명하는 말이라, 직접 상표로 등록하려 해도 식별력이 약해 어려울 수 있음 (조사자 의견).

#### 대체 이름 후보 (App Store · GitHub · USPTO · KIPRIS 대략 확인)
| 후보 | 결과 |
|---|---|
| **Frameknife** | 충돌 없음. .com 비어 있을 가능성 → 1순위 |
| Trimfold | 충돌 없음 (소멸 상표 1건뿐). .com은 등록됨, "Trim"이 설명적인 말 |
| Reelfold | 상표 충돌 없음. .com·.app 모두 등록돼 있고 "Reelful" 앱과 비슷함 |

App Store에 같은 이름의 앱이 있는 이름(Snipwise, Reelsmith, Clipfold 등)과 "SPLICE" 상표와 겹치는 이름(Splicely 등)은 뺐다. 일본·중국은 개별로 확인하지 않았다.

#### 결정 (2026-11-26)
이 조사에 따라 **Dadumi(다듬이)로 이름을 바꿨다.**

#### 당시 권장
- **지금(비공개·개인 사용)**: MiniCut 그대로 사용해도 문제없음.
- **GitHub 공개**: 사용 가능. 다만 README 첫 줄에 기존 `fwcd/mini-cut`과 다른 프로젝트임을 짧게 밝히는 것을 권장.
- **정식 배포·App Store**: 이름 변경 권장. 바꾸려면 공개 전, 앱 식별자(`com.lanco.minicut`)를 정할 때 함께 바꾸는 것이 가장 쌈(나중에 바꾸면 앱 데이터 폴더와 권한이 새로 시작됨).

## 6-1. Dadumi(다듬이) 이름 조사

조사일 2026-11-26 · 정보 조사이며 법률 자문 아님. 출원을 고려하면 변리사 선행조사(9·42류, 필요하면 41류) 권장.

**결론: 9류(소프트웨어)·42류·41류에서 충돌하는 살아 있는 상표를 찾지 못함 → GitHub 배포 위험 낮음, App Store 브랜드 위험 낮음~중간.** 변수는 "다듬이"가 일반 단어라는 점과 다른 류의 선등록.

| DB | 결과 |
|---|---|
| KIPRIS "DADUMI" | 0건 |
| KIPRIS "다듬이" | 9·42류 유효 상표 없음, 41류는 거절 1건뿐. 다른 류 등록: 40류 "다듬이(DADEUMI)"(소재 가공, 법인), 18·21류 "다듬:이(Dadum:e)"(법인), 38류(통신) "먼지다듬이 카페", 05·31류 등 |
| USPTO "dadumi/dadeumi" | 0건 |
| WIPO Global Brand DB "dadumi" | 0건 ("dadeumi"는 위 40류 한국 건과 동일) |
| TMview (EU 등) | 화면이 열리지 않아 미확인 |

| 항목 | 결과 |
|---|---|
| App Store (US·KR, iOS·Mac) | "Dadumi" 앱 없음 |
| Google Play (KR) | 같은 이름 앱 없음 (페이지 텍스트 수준 확인) |
| GitHub | 사용자 계정 `dadumi` 있음(저장소 0개, 2020년 생성), 관련 프로젝트 없음 |
| dadumi.com | 2015년부터 등록, 주차 도메인으로 보임 (내용 확인 못 함) |
| dadumi.net · .io · .kr · .co.kr | 등록 안 됨 (whois) |
| dadumi.app | DNS 응답 없음 → 미등록 가능성 높음 (미확정) |

미확인: TMview(EU·일본 등), 철자 변형(Dadoomi 등), 18·21류 건의 지정상품 상세.

## 7. 올리기 전에 꼭 할 것

1. `.gitignore` 정리 (2절의 제외 대상 + `.DS_Store`)
2. 커밋 이메일을 GitHub noreply로 (이 저장소만)
3. 라이선스 결정 후 LICENSE 추가 (예: MIT — 소스만 올리므로 무난)
4. ~~앱 메타데이터·README 정리~~ 완료 (Cargo·package 이름 `dadumi`, 설명·제작자, README)

## 8. 하면 좋은 것

- ~~앱 식별자 결정~~ `com.pathcosmos.dadumi`로 변경. 기존 `com.lanco.minicut`의 큐·자동 보관·설정은 처음 실행 때 새 폴더로 복사
- 저장소 이름: `pathcosmos/dadumi`
- 기본 Tauri 아이콘 → 자체 아이콘 (브랜딩)
- README: 무엇을 하는지, 설치·빌드 방법(`pnpm install`, `python3 scripts/bundle-ffmpeg.py`, `pnpm tauri build`), Apple Silicon·macOS 요건, ffmpeg 라이선스 안내, Resolve와 무관 문구
- 테스트 예시의 "제주 1일차"·"파리"는 그대로 두어도 무방
