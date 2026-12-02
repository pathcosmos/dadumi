# Dadumi 안정성 계획 (비정상 종료 수집 + 안정성 테스트)

작성일: 2026-12-02 · 대상: `app/` (Tauri 2 + React) · 상태: **1·2단계 구현 완료**, 3~6단계 대기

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

### 2단계 — 네이티브 크래시 수집과 사용자 화면 ✅ 구현 완료
- SIGSEGV/SIGABRT/SIGBUS 핸들러 (async-signal-safe 범위: 미리 열어 둔 fd에 마지막 이벤트·시그널 번호 `write`).
- 비정상 종료 감지 시 DiagnosticReports의 Dadumi `.ips`를 로그 폴더로 복사.
- 다음 실행 때 "지난번 문제가 있었습니다" 안내 + 메뉴 "진단 정보 내보내기"(로그·크래시 리포트·버전·OS·ffmpeg 정보 zip, 경로 마스킹). 문구는 16개 언어 카탈로그에 추가.
- 완료 기준: 앱에 일부러 SIGSEGV를 보내면 다음 실행 때 안내가 뜨고 zip에 `.ips`가 들어 있다.
- 구현: `diag.rs`의 시그널 처리기(SIGSEGV/SIGABRT/SIGBUS → `last-signal`에 `CRASH n`, 원래 처리기에 넘긴 뒤 기본 동작으로 다시 보냄 / SIGTERM·SIGINT·SIGHUP → `TERM n`, 내 마커만 지우고 끝남), `.ips` 수집(pid가 같은 리포트를 5초 간격 최대 60초 찾아 `crash-reports/`로 복사, 10개 유지), `crash_notice`·`export_diagnostics` 명령, 도움말 › 진단 정보 내보내기, `CrashNotice` 안내, `dadumi --export-diagnostics <파일.zip>`(창 없이).
- zip: `dadumi.log*`, `last-signal.txt`, `crash-reports/*.ips`, `info.txt`(버전·macOS·칩·메모리·ffmpeg·언어). 홈 경로는 `~`, 다른 `/Users/<이름>`(이스케이프된 `\/Users\/` 포함)은 `<user>`. 확장 속성(`._` 파일)은 넣지 않는다. 마커는 넣지 않는다.
- 남긴 것: 릴리스 빌드 백트레이스의 함수 이름(dSYM 보관)은 결정하지 않았다 → 6단계 릴리스 연결 때 정한다. `.ips`는 macOS가 이미 사용자 이름을 `USER`로 가려서 쓴다.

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

### 쓰는 법

각 단계는 Claude Code의 `/goal`로 자동 진행한다 ([문서](https://code.claude.com/docs/en/goal.md)). 새 세션에서 아래 순서로 입력한다.

1. `/model <권장 모델>` → `/effort <권장 effort>`
2. 권한 모드를 auto로 두면 자리를 비워도 진행된다 (기본 모드면 명령마다 승인을 묻는다)
3. 해당 단계의 블록 전체를 붙여 넣는다 (`/goal`로 시작, 4,000자 이하)

`/goal`의 판정 모델은 파일을 읽거나 명령을 실행하지 않고 **대화에 보인 내용만** 판단한다. 그래서 각 goal의 완료 조건은 "테스트 출력이 대화에 보인다"처럼 적었다. 진행 상황은 `/goal`, 중단은 `/goal clear`.

브랜치 규칙(모든 단계 공통): 직전 단계의 PR이 main에 병합됐으면 main에서, 아니면 직전 단계 브랜치에서 새 브랜치를 딴다. 커밋까지만 하고 푸시·PR은 사람이 확인한 뒤 한다.

| 단계 | 권장 모델 | effort | 이유 |
|---|---|---|---|
| 1 (완료) | Sonnet 5.5 | medium | 범위가 정해진 구현, 기존 패턴 따름 |
| 2 | Opus 5.5 | high | 시그널 핸들러(async-signal-safe)·macOS 크래시 리포트 등 미묘한 부분, 실제 크래시 유도 검증 |
| 3 | Sonnet 5.5 | high | 케이스가 많고 반복적, 탐색·테스트 작성 중심 (구조 판단이 필요한 수정은 Opus) |
| 4 | Sonnet 5.5 | medium | 불변식 정의만 정하면 구현은 단순 |
| 5 | Sonnet 5.5 | medium | 하네스 작성·짧은 시험 실행. 원인 분석이 필요하면 해당 건만 Opus high |
| 6 | Sonnet 5.5 | medium | 스크립트·문서 연결 |

### 1단계 (완료, 기록용)

```text
docs/stability-plan.md 1단계를 구현한다. app/src-tauri/src/diag.rs에 로테이션 로그(1MB×5, app_log_dir), panic 훅, 실행 마커(running.lock, 정상 종료 시 삭제·남아 있으면 이전 비정상 종료로 기록), log_event 명령, ffmpeg 종료 상태(코드·시그널·stderr 끝 20줄) 기록을 만들고, 프런트에는 onerror/unhandledrejection 수집과 ErrorBoundary를 넣는다. 로그 쓰기 실패가 앱을 죽이면 안 되고 panic="abort"는 쓰지 않는다. 완료 기준: cargo test, vitest, tsc 통과 및 문서의 1단계 완료 기준 충족.
```

### 2단계 — Opus 5.5 / high

```text
/goal docs/stability-plan.md 2단계를 구현한다. 브랜치는 문서 5절의 브랜치 규칙대로 stability-crash-report를 만든다(1단계 브랜치는 stability-logging). (1) app/src-tauri/src/diag.rs에 SIGSEGV/SIGABRT/SIGBUS 핸들러를 추가한다: async-signal-safe 함수만 써서 미리 열어 둔 fd에 시그널 번호만 write한 뒤 기본 동작으로 되돌려 다시 raise한다. SIGTERM은 "종료 요청"으로 기록하고 마커를 지운 뒤 정상 종료 경로로 끝낸다. (2) 비정상 종료를 감지하면 ~/Library/Logs/DiagnosticReports에서 시각이 맞는 Dadumi .ips를 로그 폴더로 복사한다. (3) 다음 실행 때 화면 위쪽에 안내를 띄우고, 메뉴 "진단 정보 내보내기"를 만든다: 로그·.ips·버전·OS·ffmpeg 정보를 zip으로 묶고 홈 경로와 사용자 이름을 마스킹하며 자동 전송은 하지 않는다. 문구는 app/src/locales의 16개 언어 모두에 넣는다(메뉴·네이티브 문구는 각 언어의 native.json). (4) 릴리스 빌드의 strip 때문에 백트레이스에 이름이 없는 문제는 dSYM 보관 여부를 정해 문서에 적는다. 완료 조건: ① cd app/src-tauri && cargo test --lib, ② cd app && npx vitest run --exclude '**/e2e*', ③ npx tsc --noEmit 가 모두 통과한 출력이 대화에 보인다. ④ 디버그 빌드를 띄워 kill -SEGV를 보낸 뒤 다시 띄웠을 때 로그에 시그널 기록과 .ips 복사(또는 .ips를 못 찾았다는 기록)가 남은 것을 cat으로 보여 준다. ⑤ kill -TERM 후 재실행에서는 비정상 종료 경고가 없음을 보여 준다. ⑥ 내보내기로 만든 zip을 unzip -l로 보여 주고, 그 안의 로그에 홈 경로가 없음을 grep으로 보여 준다. ⑦ stability-plan.md의 2단계 상태와 6절 기록을 갱신하고 커밋한다(푸시는 하지 않음). 40턴을 넘으면 그때까지 한 것과 남은 것을 정리하고 멈춘다.
```

### 3단계 — Sonnet 5.5 / high

```text
/goal docs/stability-plan.md 3단계를 수행한다. 브랜치는 문서 5절의 브랜치 규칙대로 stability-fault-tests를 만든다(직전 단계 브랜치는 stability-crash-report). (1) app/src-tauri/src의 lib.rs·proxy.rs·mcp.rs·diag.rs에서 unwrap/expect/lock().unwrap()/슬라이스·인덱싱/as 정수 캐스트를 찾아, 사용자 입력이나 외부 상태로 터질 수 있는 것부터 위험도 순 표로 stability-plan.md에 기록한다. 위험 상위 항목은 고친다. (2) 다음 항목마다 Rust 테스트·vitest e2e·app/scripts의 재현 스크립트 중 하나를 만든다: 0바이트·잘린·헤더 깨진 mp4/mkv/mts(ffmpeg로 만들어 자르기), 오디오만 있는 파일, 해상도·fps 극단값, 인코딩 중 원본 삭제, 디스크 가득 참(hdiutil로 만든 작은 디스크 이미지에 출력), 쓰기 권한 없는 출력 폴더, 손상된 .dadumi·큐 JSON과 이전 버전 스키마, 인코딩 중 ffmpeg kill -9, 앱 kill -9 후 고아 ffmpeg와 .part 잔존. (3) 앱이 죽거나 원문 그대로의 ffmpeg 로그만 보이는 경우는 재현 테스트를 먼저 만들고 고친다. 완료 조건: ① cargo test --lib, ② npx vitest run(새 e2e 포함), ③ npx tsc --noEmit 통과 출력이 대화에 보인다. ④ 위 항목마다 결과(통과/고침/알려진 한계)를 표로 stability-plan.md에 적고 그 표를 대화에 보여 준다. ⑤ 커밋한다(푸시는 하지 않음). 50턴을 넘으면 그때까지 한 것과 남은 것을 정리하고 멈춘다.
```

### 4단계 — Sonnet 5.5 / medium

```text
/goal docs/stability-plan.md 4단계를 수행한다. 브랜치는 문서 5절의 브랜치 규칙대로 stability-fuzz를 만든다(직전 단계 브랜치는 stability-fault-tests). (1) app/src/core의 editor.ts·compound.ts·history.ts·projectDoc.ts 등 순수 편집 로직에 시드 고정 난수로 임의 편집 시퀀스(클립 추가·삭제·순서 바꾸기·자르기·구간 지정·컴파운드 만들기/풀기·undo/redo·저장→불러오기)를 만드는 vitest 퍼즈 테스트를 만든다. 외부 라이브러리는 추가하지 않는다. (2) 불변식: 구간이 원본 길이 안에 있고 겹치지 않음, 타임라인 총 길이 = 구간 길이 합, undo 후 redo하면 같은 상태, 저장→불러오기 왕복이 같은 상태, NaN·음수 길이 없음. (3) 실패하면 시드와 줄인 최소 시퀀스를 별도 테스트로 고정하고 고친다. 완료 조건: ① 시드 20개 × 500단계 퍼즈가 통과한 npx vitest run 출력, ② npx tsc --noEmit 통과 출력이 대화에 보인다. ③ 발견·수정한 버그 목록(없으면 없음)을 stability-plan.md 6절에 적고 대화에 보여 준다. ④ 커밋한다(푸시는 하지 않음). 30턴을 넘으면 그때까지 한 것과 남은 것을 정리하고 멈춘다.
```

### 5단계 — Sonnet 5.5 / medium

장시간 실행 자체는 `/goal`에 맡기지 않는다 (판정이 실행 끝까지 미뤄지고, 몇 시간 동안 세션이 묶인다). goal은 하네스를 만들고 30분 시험 실행까지 하며, 8~24시간 실행은 사람이 따로 돌린 뒤 결과 분석을 요청한다.

```text
/goal docs/stability-plan.md 5단계의 하네스를 만든다. 브랜치는 문서 5절의 브랜치 규칙대로 stability-soak를 만든다(직전 단계 브랜치는 stability-fuzz). (1) app/scripts/soak.py: 디버그 빌드 앱을 띄우고 docs/agents.md의 MCP 도구(dadumi --mcp 중계기, 개발 빌드는 DADUMI_MCP_SOCKET로 별도 소켓)를 써서 짧은 테스트 영상으로 프로젝트 만들기·set_project로 구간 바꾸기·enqueue·start_encoding·pause_encoding·cancel_job·retry_job·clear_finished를 무작위로 반복한다. 시험 영상은 ffmpeg testsrc로 만들고 sample-mov는 쓰지 않는다. (2) 10초마다 앱 RSS, 열린 파일 수(lsof), 자식 ffmpeg 수, 로그 폴더 크기, 큐 상태를 CSV로 기록하고, 앱이 죽으면 그 시각과 로그 끝부분을 남기고 멈춘다. (3) app/scripts/soak-report.py: CSV에서 처음 10%와 마지막 10%의 평균을 비교해 증가율과 판정(평탄/의심/누수)을 출력한다. 완료 조건: ① soak.py를 30분 실행한 뒤 soak-report.py 출력이 대화에 보인다. ② 실행 중 크래시 여부와 로그의 PANIC/WARN 개수를 보여 준다. ③ 8시간 실행 명령과 결과 분석 방법을 stability-plan.md에 적고 커밋한다(푸시는 하지 않음). 30턴을 넘으면 그때까지 한 것과 남은 것을 정리하고 멈춘다.
```

### 6단계 — Sonnet 5.5 / medium

```text
/goal docs/stability-plan.md 6단계를 수행한다. 브랜치는 문서 5절의 브랜치 규칙대로 stability-release를 만든다(직전 단계 브랜치는 stability-soak). (1) app/scripts/build-release.py 끝에, 만든 앱 번들을 실제로 띄워 self_check를 돌리고 로그에 PANIC·비정상 종료 기록이 없는지, running.lock이 정상 종료 후 지워지는지 확인하는 스모크 단계를 넣는다(서명·공증 없이도 돌 수 있는 옵션 포함). (2) docs/publish-check.md에 안정성 점검 항목(스모크 통과, soak 결과, 크래시 수집 동작)을 넣는다. (3) stability-plan.md 끝에 1~5단계에서 발견·수정한 크래시와 재발 방지 테스트 목록을 정리하고 남은 위험을 적는다. 완료 조건: ① 서명 없는 빌드로 스모크 단계를 실행한 출력이 대화에 보인다. ② cargo test --lib, npx vitest run --exclude '**/e2e*', npx tsc --noEmit 통과 출력이 대화에 보인다. ③ 정리한 목록을 대화에 보여 주고 커밋한다(푸시는 하지 않음). 25턴을 넘으면 그때까지 한 것과 남은 것을 정리하고 멈춘다.
```

## 6. 기록

- 2026-12-02: 계획 작성, 1단계 구현.
  - 검증: `cargo test --lib` 63개 통과(diag 5개 추가), `vitest` 296개 통과(diag 4개 추가), `tsc` 통과.
  - 실제 기동 확인: 디버그 빌드 실행 → `running.lock` 생성·시작 로그 → `kill -9` 후 재실행 시 "지난 실행이 정상 종료되지 않았음" WARN 기록.
  - 미확인: 릴리스(서명) 번들에서의 동작, 실제 panic·프런트 예외·ErrorBoundary 화면(단위 테스트로만 확인), 정상 종료(Cmd+Q) 시 마커 삭제.
- 2026-12-02: 2단계 구현 (브랜치 `stability-crash-report`, `stability-logging` 위).
  - 검증: `cargo test --lib` 71개 통과(diag 8개 추가: 시그널 파일 형식·해석, 크래시 정보, .ips 찾기·복사·정리, 내보내기 마스킹, zip 내용), `vitest` 296개 통과(i18n 16개 언어 키 일치 포함), `tsc` 통과.
  - 실제 확인(디버그 빌드, Mac mini M6 · macOS 27.2.1):
    - `kill -SEGV` → 종료 상태 139, `last-signal`에 `CRASH 11`. 다시 실행하면 로그에 `WARN 지난 실행이 정상 종료되지 않았음: 시그널 SIGSEGV(11)`와 `INFO 크래시 리포트 복사: dadumi-2026-12-02-155229.ips`(같은 pid의 리포트, 실행 직후 바로 찾음).
    - `kill -TERM` → `TERM 15`, 마커 삭제. 다시 실행하면 경고 없이 `INFO 지난 실행은 종료 요청(SIGTERM(15))으로 끝남`.
    - `dadumi --export-diagnostics` → zip 6개 항목(폴더 2, .ips, info.txt, last-signal.txt, dadumi.log), 압축을 푼 파일 어디에도 홈 경로·사용자 이름 없음.
  - 미확인: 화면 위쪽 안내(`CrashNotice`)가 실제로 보이는지와 메뉴에서 저장 창을 거친 내보내기(같은 `export_diagnostics` 경로를 CLI로만 확인), 실제 메모리 접근 오류·스택 넘침으로 난 SIGSEGV(보낸 시그널로만 확인), 릴리스(서명) 번들.
