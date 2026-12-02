# Dadumi 안정성 계획 (비정상 종료 수집 + 안정성 테스트)

작성일: 2026-12-02 · 대상: `app/` (Tauri 2 + React) · 상태: **1단계 구현 완료**, 2~6단계 대기

## 1. 목표

1. 앱이 **어떤 경우에 갑자기 멈추거나 종료되는지** 빠짐없이 모으고, 사용자가 개발자에게 전달할 수 있게 한다.
2. 실제 쓰는 조건(긴 인코딩, 큰 원본, NAS, 디스크 부족 등)에서 **죽지 않는지 반복해서 검증**한다.
3. 발견한 문제는 재현 테스트를 먼저 만들고 고친다.

원칙
- **수집은 로컬 저장 + 사용자가 직접 내보내기**만 한다. 자동 전송(Sentry 등)은 하지 않는다 (경로·파일명 등 개인정보, 외부 의존).
- 로그에는 홈 폴더 경로를 `~`로 바꿔 쓰고, ffmpeg 인자의 경로는 파일 이름만 남긴다 (ffmpeg stderr 안의 다른 경로는 그대로일 수 있어 2단계 내보내기 때 한 번 더 마스킹).
- 수집 코드가 앱을 죽이면 안 된다. 로그 쓰기 실패는 조용히 무시한다.
- `panic = "abort"`는 계속 금지한다 (wry의 WebKit 예외 처리, `Cargo.toml` 주석 참고).

## 2. 현황 (2026-12-02 코드 확인)

있던 것: 종료 시 ffmpeg 정리(`kill_all_and_cleanup`, `spawn_reaper`), 종료 확인창, `.part` 임시 출력, 큐 복원, `self_check`, `smoke_*`, 단위 테스트(Rust 57, vitest 다수), MCP 소켓(`mcp.rs`).

없던 것: 로그 파일, Rust panic 훅, 프런트 `onerror`/`unhandledrejection`/ErrorBoundary, 비정상 종료 감지, 진단 내보내기, 장애 주입·장시간 테스트.

## 3. 비정상 종료 유형과 수집 방법

| 유형 | 예 | 수집 방법 |
|---|---|---|
| Rust panic | `unwrap`, `lock().unwrap()` 독 상태, 인덱싱 | `panic::set_hook` → 로그 (스레드·위치·백트레이스) |
| 프런트 예외 | 렌더 오류로 흰 화면, 미처리 Promise | `onerror`/`unhandledrejection`/ErrorBoundary → `log_event` |
| 네이티브 크래시 | SIGABRT/SEGV, WebKit·Objective-C 예외 (0.1.1 사례) | 시그널 핸들러(마지막 이벤트 기록) + 다음 실행 때 `~/Library/Logs/DiagnosticReports`의 `.ips` 수집 |
| 강제 종료 | OOM, `kill -9`, 전원 | 실행 마커(`running.lock`)가 남아 있으면 "지난 실행 비정상 종료" |
| ffmpeg 비정상 종료 | 시그널 종료, 종료 코드, stderr 끝부분 | 종료 상태·마지막 N줄 기록 |

## 4. 단계

각 단계는 독립된 PR로 낸다. 앞 단계가 끝나야 다음 단계가 의미 있다 (로그가 없으면 이후 테스트 실패를 해석할 수 없다).

### 1단계 — 수집 기반 ✅ 구현 완료
- `app/src-tauri/src/diag.rs`: 로그 파일(로테이션 1MB × 5), panic 훅, 실행 마커, `log_event` 명령, ffmpeg 종료 상태 기록.
- 프런트: `onerror`/`unhandledrejection` 수집, ErrorBoundary(흰 화면 대신 복구 화면).
- 완료 기준: panic·프런트 예외·ffmpeg 실패가 로그에 남고, 마커 남은 채 재시작하면 "비정상 종료"가 로그에 남는다. `cargo test`·`vitest`·`tsc` 통과.
- 남긴 것(2단계로): 시그널 핸들러, DiagnosticReports 수집, 사용자 화면 안내.
- 알려진 한계: SIGTERM으로 끝나면(atexit이 안 돌아) 마커가 남아 다음 실행에 "비정상 종료"로 보인다 (로그아웃·시스템 종료 때도 해당할 수 있음) → 2단계 시그널 핸들러에서 SIGTERM은 "종료 요청"으로 따로 기록. 릴리스 빌드는 `strip = true`라 panic 백트레이스에 함수 이름이 없고 주소만 나온다 (dSYM 보관 여부는 2단계에서 결정).

### 2단계 — 네이티브 크래시 수집과 사용자 화면
- SIGSEGV/SIGABRT/SIGBUS 핸들러 (async-signal-safe 범위: 미리 열어 둔 fd에 마지막 이벤트·시그널 번호 `write`).
- 비정상 종료 감지 시 DiagnosticReports의 Dadumi `.ips`를 로그 폴더로 복사.
- 다음 실행 때 "지난번 문제가 있었습니다" 안내 + 메뉴 "진단 정보 내보내기"(로그·크래시 리포트·버전·OS·ffmpeg 정보 zip, 경로 마스킹). 문구는 16개 언어 카탈로그에 추가.
- 완료 기준: 앱에 일부러 SIGSEGV를 보내면 다음 실행 때 안내가 뜨고 zip에 `.ips`가 들어 있다.

### 3단계 — 정적 점검과 입력·환경 장애 주입 테스트
- `unwrap/expect/lock().unwrap()`, 인덱싱, 정수 캐스트를 분류해 위험 순서 표를 만든다. 신규 코드에만 `clippy::unwrap_used` 경고.
- 입력: 깨진·0바이트·잘린 mkv/mts, 오디오만 있는 파일, 해상도·fps 극단값.
- 환경: 인코딩 중 원본 삭제, NAS 끊김, 디스크 가득 참(작은 디스크 이미지), 쓰기 권한 없음.
- 파일: 손상된 프로젝트·큐 JSON, 이전 버전 스키마.
- 프로세스: 인코딩 중 ffmpeg `kill -9`, 앱 `kill -9` 후 고아 프로세스·`.part` 잔존 여부.
- 완료 기준: 위 항목마다 자동화된 테스트(또는 재현 스크립트)가 있고, 앱이 죽지 않거나 사람이 읽을 오류를 낸다.

### 4단계 — 편집 불변식 퍼즈와 UI 부하
- `core/editor.ts` 등 순수 로직에 임의 편집 시퀀스(추가·삭제·자르기·붙이기·undo/redo)를 돌려 불변식(길이 합, 구간 겹침 없음, undo 왕복)을 검증.
- 4K 클립 다수 로드 시 메모리·썸네일·프록시 캐시 한도 확인.
- 완료 기준: 시드 고정 퍼즈 수천 회 통과, 발견된 버그는 최소 재현 테스트로 고정.

### 5단계 — 장시간(soak) 테스트
- 기존 `mcp.rs` 소켓으로 에이전트를 붙여 클립 편집·큐 적재·취소·일시정지를 반복.
- 8~24시간 동안 메모리(RSS)·열린 파일 수·자식 프로세스 수·로그 증가량을 주기 기록해 누수를 찾는다.
- 완료 기준: 24시간 동안 크래시 0, RSS·FD·자식 프로세스가 상한 안에서 평탄.

### 6단계 — 릴리스 파이프라인 연결과 정착
- 서명된 번들을 실제로 띄워 `self_check`를 돌리는 스모크를 `build-release.py` 후 단계에 포함.
- 발견·수정한 크래시 목록과 재발 방지 테스트를 이 문서 끝에 기록.
- 완료 기준: 릴리스 전 체크리스트(`docs/publish-check.md`)에 안정성 항목 추가.

## 5. 단계별 goal text와 권장 모델·effort

세션을 새로 시작할 때 아래 goal text를 그대로 붙여 넣는다.

| 단계 | 권장 모델 | effort | 이유 |
|---|---|---|---|
| 1 (완료) | Sonnet 5.5 | medium | 범위가 정해진 구현, 기존 패턴 따름 |
| 2 | Opus 5.5 | high | 시그널 핸들러(async-signal-safe)·macOS 크래시 리포트 등 미묘한 부분, 실제 크래시 유도 검증 |
| 3 | Sonnet 5.5 | high | 케이스가 많고 반복적, 탐색·테스트 작성 중심 (구조 판단이 필요한 수정은 Opus) |
| 4 | Sonnet 5.5 | medium | 불변식 정의만 정하면 구현은 단순 |
| 5 | Sonnet 5.5 | medium | 하네스 작성·장시간 모니터링. 원인 분석이 필요하면 해당 건만 Opus high |
| 6 | Sonnet 5.5 | medium | 스크립트·문서 연결 |

**1단계 goal text**
> `docs/stability-plan.md` 1단계를 구현한다. `app/src-tauri/src/diag.rs`에 로테이션 로그(1MB×5, app_log_dir), panic 훅, 실행 마커(running.lock, 정상 종료 시 삭제·남아 있으면 이전 비정상 종료로 기록), `log_event` 명령, ffmpeg 종료 상태(코드·시그널·stderr 끝 20줄) 기록을 만들고, 프런트에는 onerror/unhandledrejection 수집과 ErrorBoundary를 넣는다. 로그 쓰기 실패가 앱을 죽이면 안 되고 `panic="abort"`는 쓰지 않는다. 완료 기준: cargo test, vitest, tsc 통과 및 문서의 1단계 완료 기준 충족.

**2단계 goal text**
> `docs/stability-plan.md` 2단계를 구현한다. SIGSEGV/SIGABRT/SIGBUS 핸들러(async-signal-safe, 미리 열어 둔 fd에 마지막 이벤트와 시그널 번호만 write)를 diag.rs에 추가하고, 비정상 종료 감지 시 ~/Library/Logs/DiagnosticReports의 Dadumi .ips를 로그 폴더로 복사한다. 다음 실행 때 안내 대화상자와 메뉴 "진단 정보 내보내기"(로그·.ips·버전·OS·ffmpeg 정보 zip, 홈 경로 마스킹, 자동 전송 없음)를 만들고 문구는 16개 언어 카탈로그에 넣는다. 완료 기준: 실행 중인 앱에 SIGSEGV를 보내면 다음 실행에 안내가 뜨고 zip에 .ips가 들어 있다. cargo test·vitest·tsc 통과.

**3단계 goal text**
> `docs/stability-plan.md` 3단계를 수행한다. 먼저 lib.rs·proxy.rs·mcp.rs의 unwrap/expect/lock().unwrap()/인덱싱/정수 캐스트를 위험도 순 표로 정리하고 문서에 기록한다. 이어서 깨진·0바이트·잘린 mkv/mts, 오디오만 있는 파일, 인코딩 중 원본 삭제, 디스크 가득 참, 쓰기 권한 없음, 손상된 프로젝트·큐 JSON, ffmpeg·앱 kill -9 후 고아 프로세스/.part 잔존 항목마다 자동 테스트나 재현 스크립트를 만든다. 발견한 크래시는 재현 테스트를 먼저 만들고 고친다. 완료 기준: 모든 항목에서 앱이 죽지 않거나 사람이 읽을 오류를 내며, 결과를 문서에 기록.

**4단계 goal text**
> `docs/stability-plan.md` 4단계를 수행한다. core/editor.ts 등 순수 편집 로직에 시드 고정 임의 편집 시퀀스(추가·삭제·자르기·붙이기·undo/redo) 퍼즈 테스트를 vitest로 만들고 불변식(총 길이, 구간 겹침 없음, undo 왕복 동일)을 검증한다. 발견한 버그는 최소 재현 테스트로 고정해 고친다. 4K 다수 로드 시 메모리와 캐시 한도도 확인해 문서에 기록.

**5단계 goal text**
> `docs/stability-plan.md` 5단계를 수행한다. mcp.rs 소켓으로 클립 편집·큐 적재·취소·일시정지를 반복하는 soak 하네스를 app/scripts에 만들고, RSS·열린 파일 수·자식 프로세스 수·로그 크기를 주기적으로 CSV로 기록한다. 8시간 실행 후 증가 추세를 분석해 누수나 크래시를 보고하고 문서에 결과를 기록한다. 24시간 실행은 사용자가 별도로 요청할 때 진행.

**6단계 goal text**
> `docs/stability-plan.md` 6단계를 수행한다. build-release.py 후단계에 서명된 번들을 실제로 띄워 self_check를 돌리는 스모크를 추가하고, docs/publish-check.md에 안정성 점검 항목을 넣으며, 발견·수정한 크래시와 재발 방지 테스트 목록을 stability-plan.md 끝에 정리한다.

## 6. 기록

- 2026-12-02: 계획 작성, 1단계 구현.
  - 검증: `cargo test --lib` 63개 통과(diag 5개 추가), `vitest` 296개 통과(diag 4개 추가), `tsc` 통과.
  - 실제 기동 확인: 디버그 빌드 실행 → `running.lock` 생성·시작 로그 → `kill -9` 후 재실행 시 "지난 실행이 정상 종료되지 않았음" WARN 기록.
  - 미확인: 릴리스(서명) 번들에서의 동작, 실제 panic·프런트 예외·ErrorBoundary 화면(단위 테스트로만 확인), 정상 종료(Cmd+Q) 시 마커 삭제.
