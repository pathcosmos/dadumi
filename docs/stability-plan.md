# Dadumi 안정성 계획 (비정상 종료 수집 + 안정성 테스트)

작성일: 2026-12-02 · 대상: `app/` (Tauri 2 + React) · 상태: **1~6단계 구현 완료**(5단계는 30분 시험만, 8시간 실행은 아래 8절 명령으로). 정리는 9절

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

### 3단계 — 정적 점검과 입력·환경 장애 주입 테스트 ✅ 구현 완료 (결과는 7절)
- `unwrap/expect/lock().unwrap()`, 인덱싱, 정수 캐스트를 분류해 위험 순서 표를 만든다. 신규 코드에만 `clippy::unwrap_used` 경고.
- 입력: 깨진·0바이트·잘린 mkv/mts, 오디오만 있는 파일, 해상도·fps 극단값.
- 환경: 인코딩 중 원본 삭제, NAS 끊김, 디스크 가득 참(작은 디스크 이미지), 쓰기 권한 없음.
- 파일: 손상된 프로젝트·큐 JSON, 이전 버전 스키마.
- 프로세스: 인코딩 중 ffmpeg `kill -9`, 앱 `kill -9` 후 고아 프로세스·`.part` 잔존 여부.
- 완료 기준: 위 항목마다 자동화된 테스트(또는 재현 스크립트)가 있고, 앱이 죽지 않거나 사람이 읽을 오류를 낸다.

### 4단계 ✅ — 편집 불변식 퍼즈와 UI 부하
- `core/editor.ts` 등 순수 로직에 임의 편집 시퀀스(추가·삭제·자르기·붙이기·undo/redo)를 돌려 불변식(길이 합, 구간 겹침 없음, undo 왕복)을 검증.
- 4K 클립 다수 로드 시 메모리·썸네일·프록시 캐시 한도 확인.
- 완료 기준: 시드 고정 퍼즈 수천 회 통과, 발견된 버그는 최소 재현 테스트로 고정.

### 5단계 ✅ — 장시간(soak) 테스트
- 기존 `mcp.rs` 소켓으로 에이전트를 붙여 클립 편집·큐 적재·취소·일시정지를 반복.
- 8~24시간 동안 메모리(RSS)·열린 파일 수·자식 프로세스 수·로그 증가량을 주기 기록해 누수를 찾는다.
- 완료 기준: 24시간 동안 크래시 0, RSS·FD·자식 프로세스가 상한 안에서 평탄.

### 6단계 ✅ — 릴리스 파이프라인 연결과 정착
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
- 2026-12-02: 3단계 수행 (브랜치 `stability-fault-tests`, `stability-crash-report` 위). 위험 코드 7건 수정, 장애 시험 추가, 결과는 7절.
  - 검증: `cargo test --lib` 83개 통과(fault_tests 12개 추가), `vitest` 전체 335개 통과·9개 건너뜀(환경변수가 있어야 도는 기존 e2e), `tsc` 통과.
- 2026-12-02: 4단계 수행 (브랜치 `stability-fuzz`, `stability-fault-tests` 위). 편집 로직 퍼즈 테스트 추가, 버그 1건 수정.
  - 구성: `app/src/core/editFuzzKit.ts`(시드 고정 mulberry32, 연산 선택·적용, 불변식 검사), `editFuzz.test.ts`(시드 1~20 × 500단계), `editFuzzRegression.test.ts`(찾은 버그의 최소 재현). 외부 라이브러리 없음.
  - 연산: addClip·removeClip·moveClip·addSegment·updateSegment(범위 밖·거꾸로 값 포함)·removeSegment·clearSegments·splitAt·removeRange·deletePieces·mergePieces·trimPiece·makeCompound·compoundAll·moveUnit·removeUnit·ungroup(컴파운드 풀기 + normalizeEntries)·normalizeEntries, undo/redo(history), 매 단계 저장→불러오기(`makeDoc`→`serializeProject`→`parseProject`).
  - 불변식: 구간이 0~원본 길이 안·시작 순·겹치지 않음·길이 > 0, 타임라인 총 길이 = 구간 길이 합(블록 오프셋 연속), NaN·음수·무한대 없음, id 중복 없음, 컴파운드 구성원은 이어져 있음, push 뒤 undo → 이전 상태, undo→redo·redo→undo 원복, 저장→불러오기 결과가 깊은 비교로 같음.
  - **발견·수정한 버그**
    1. `moveClip`(editor.ts)이 컴파운드 구성원 하나만 이웃과 맞바꿔 컴파운드가 흩어짐(시드 1·단계 47 등 13개 시드에서 재현). 컴파운드 전체를 한 단위로 옮기도록 수정, 최소 재현을 `editFuzzRegression.test.ts`에 고정. 현재 UI는 `moveUnit`을 쓰므로 화면에서는 닿지 않는 경로였음.
  - 오탐으로 판명: 저장→불러오기 비교에서 키 순서만 다른 것(JSON 문자열 비교) — 깊은 비교로 바꿈. 버그 아님.
  - 알려진 한계: `removeClip`·`moveClip`은 화면에서 쓰이지 않음(죽은 코드). 퍼즈는 같은 경로 항목이 여러 개인 경우를 섞지만 음악·설정은 다루지 않음. UI 부하는 5단계 범위.
  - 검증: `vitest` 전체 통과(퍼즈 20개 + 회귀 2개 포함), `tsc` 통과.
- 2026-12-02: 5단계 하네스 구현 (브랜치 `stability-soak`, `stability-fuzz` 위). 실행·분석 방법은 8절.
  - `app/scripts/soak.py`: 디버그 빌드를 `HOME`을 바꿔 띄우고(설정·큐·로그가 진짜 데이터와 분리) `dadumi --mcp` 중계기로 프로젝트 교체(`set_project`)·`enqueue`·`start/pause_encoding`·`cancel_job`·`retry_job`·`remove_job`·`clear_finished`를 무작위(시드 고정)로 반복. 시험 영상은 ffmpeg testsrc2(1280x720, 30초). 10초마다 RSS·열린 파일 수(lsof)·자식 ffmpeg 수·로그 폴더 크기·큐 상태·WARN/PANIC 개수를 CSV로 기록. 앱이 죽으면 시각·종료 코드·로그 끝을 `crash.txt`에 남기고 멈춤(종료 코드 2). 끝낼 때 SIGTERM을 보내 `running.lock`이 지워지는지도 확인.
  - `app/scripts/soak-report.py`: 처음 10% 대 마지막 10% 평균으로 증가율·시간당 기울기·판정(평탄/의심/누수).
  - **30분 실행 결과 (시드 1, 조작 756번, 완료 작업 수백 건)**: 크래시 없음, PANIC 0, WARN 2(둘 다 `cancel_job`이 돌던 ffmpeg를 죽인 `시그널 9`, 의도한 동작), SIGTERM 뒤 `running.lock` 삭제됨. RSS 135.1→139.7MB(+3.4%), 열린 파일 71.2→68.2개, ffmpeg 최대 1개·작업 없는데 남은 표본 0%, 로그 최대 3KB → 종합 **평탄**.
  - 도구가 거절한 조작 80번은 전부 `start_encoding: Nothing is waiting in the queue`(대기 작업이 없을 때 시작 요청, 정상 거절).
  - 하네스를 만들며 알게 된 점: 디버그 빌드는 `devUrl`(localhost:1420)을 보므로 화면이 없어 MCP가 "window isn't ready"로 답한다 → `cargo build --features tauri/custom-protocol`로 `dist`를 넣어야 함(`--build` 옵션이 처리). 유닉스 소켓 경로는 약 100자 제한이라 작업 폴더는 `/tmp` 아래로 둠.
  - 알려진 한계: ① 30분은 누수를 단정하기엔 짧다(8시간 실행 필요). ② 앱 프로세스의 RSS만 잰다 — WebView(WebKit WebContent) 프로세스의 메모리는 포함되지 않아 화면 쪽 누수는 못 본다. ③ 인코더는 `h264_videotoolbox` 고정 비트레이트라 `enqueue`의 화질 측정 경로·libx265 경로는 돌지 않는다. ④ 3단계에서 못 만든 앱 전체 장애 시험(`.part` 정리 등)은 이 하네스의 취소·재시도 경로로 일부만 덮인다(취소 46번 후 출력 폴더에 `.part` 잔존 없음 확인은 아직 자동화하지 않음).

- 2026-12-03: 6단계 수행 (브랜치 `stability-release`, `stability-soak` 위). `build-release.py` 끝에 스모크 단계, `publish-check.md` 9절 안정성 점검, 이 문서 9절 정리. 검증은 아래 9절 앞 줄과 대화 기록.

## 7. 3단계 점검 결과 (2026-12-02)

### 7.1 위험 코드 점검 (프로덕션 코드, `lib.rs`·`proxy.rs`·`mcp.rs`·`diag.rs`)

`unwrap` 44(그중 `lock().unwrap()` 37) · `expect` 1 · 인덱싱 약 30 · `as` 캐스트 약 40곳을 읽고 분류했다. 위험도 순:

| 순위 | 위치 | 패턴 | 터지는 조건 | 조치 |
|---|---|---|---|---|
| 1 | `lib.rs` `run_ffmpeg` 등 2곳 | `text[len-4000..]` 바이트 슬라이스 | ffmpeg stderr에 한글·이모지 파일 이름이 있고 자르는 자리가 글자 가운데일 때 panic. `async` 명령이라 화면의 `invoke`가 끝나지 않을 수 있음 | `tail_str`(문자 경계)로 교체 ✅ |
| 2 | `lib.rs`·`proxy.rs`·`mcp.rs` | `lock().unwrap()` 37곳 | 어느 스레드든 잠금을 쥔 채 panic하면 잠금이 "독"이 되어, 창 닫기(`has_running`)·종료(`kill_all_and_cleanup`)까지 연쇄 panic → 앱을 끌 수 없음 | `lock_safe()`(독이어도 값 사용)로 교체 ✅ (테스트 코드 포함 44곳) |
| 3 | stderr 읽기 8곳 | `lines().map_while(Result::ok)` | 유효하지 않은 UTF-8 줄에서 읽기가 멈춰 파이프가 차면 ffmpeg가 멈춤 (SMB·NAS의 옛 인코딩 파일 이름 등) | `lines_lossy`(깨진 글자로 바꿔 계속 읽기) ✅ |
| 4 | `lib.rs` `measure_speed` | `s2.lock()[i].push` | 실행 수와 시리즈 수가 어긋나면 잠금을 쥔 채 인덱스 panic (→ 2번으로 연쇄) | `get_mut`으로 교체 ✅ |
| 5 | `lib.rs` `render` 진행률 | `us / 1e6 / total_duration` | 전체 길이 0 → inf·NaN → JSON `null` | 길이 0이면 0으로 ✅ |
| 6 | `lib.rs` `probe` | 오류 원문 그대로 | 손상 파일: `[mov,mp4 @ 0x7a…] moov atom not found` 같은 내부 표시·전체 경로가 화면에 | `unreadable_media`로 한 줄 정리 ✅ |
| 7 | `lib.rs` `render`·`run_many` | 시그널로 죽으면 stderr 비어 있음 | `kill -9`된 ffmpeg → 빈 오류 문구 | `failure_text`로 종료 방식 표시 ✅ |
| – | 이미 안전 | `ParallelStage` | 실행·길이·조각 수 불일치 | `stage_ok`가 `render` 앞에서 검사함 (확인) |
| – | 이미 안전 | `child.stdout.take().unwrap()` 4곳 | `piped()`로 만든 직후라 `None`이 될 수 없음 | 그대로 |
| – | 이미 안전 | `as` 캐스트 | Rust의 실수→정수 변환은 포화(NaN은 0), `as u32` 등은 wrap만 하고 panic 없음. `proxy_size`는 `u32::MAX`·0까지 시험 | 시험으로 확인 |
| – | 의도된 것 | `expect("error while building tauri application")` | 시작 실패 | panic 훅이 로그에 남김 |
| – | 안전 증명 | `diag.rs` 시그널 처리기 | 고정 크기 버퍼(32바이트, 최대 6+10+1 사용), 할당·잠금 없음 | 그대로 |

### 7.2 항목별 결과

| 항목 | 결과 | 시험 |
|---|---|---|
| 0바이트·절반 잘린·헤더 깨진 mp4/mkv/mts, 글 파일(.mp4) | **통과 + 고침**: 20개 파일 × 8개 기능(probe·썸네일·빠른 썸네일·사본·파형·음량·색 분석·프레임)에서 panic·멈춤 0. 다만 probe 오류가 내부 표시 포함 원문이어서 읽기 쉬운 문장으로 고침 | `fault_tests::media_fault_matrix_never_panics_or_hangs` |
| 오디오만 있는 파일(.mp4) | **고침**: probe는 통과하지만 영상 정보가 없다. 화면이 영상으로 넣으면 나중에 인코딩이 "스트림 없음"으로 실패했음 → 넣을 때 막고 음악 목록을 안내 | 같은 행렬 + `App.tsx` 가드 |
| 극단 해상도(16×16, 7680×4320)·fps(1, 240), 한글·이모지 이름 | **통과**: 모든 기능 성공 | 같은 행렬 |
| 극단 입력값(`proxy_size`에 0·`u32::MAX`, 이상한 ffprobe JSON, NaN·무한대 길이) | **통과** | `proxy_size_and_bytes_survive_extreme_input`, `parse_source_survives_odd_ffprobe_json` |
| 인코딩 중 원본 삭제 | **알려진 동작**: 같은 디스크의 파일은 ffmpeg가 이미 연 파일로 끝까지 성공. NAS·외장 드라이브가 빠지는 경우는 입출력 오류로 실패하며 "입출력 오류" 안내로 분류됨(문장으로만 시험, 실제 분리는 재현하지 못함) | `e2e-fault.test.ts` |
| 디스크 가득 참 (`hdiutil` 4MB 이미지) | **통과 + 고침**: ffmpeg가 `No space left on device`로 실패, 최종 이름 파일 없음. 원문만 보이던 것에 "저장 공간 부족" 안내 추가 | `e2e-fault.test.ts`, `errorHint.test.ts` |
| 쓰기 권한 없는 출력 폴더 | **통과 + 고침**: `Permission denied` → "쓰기 권한" 안내 | 같은 곳 |
| 원본 없음 / 잘린 원본 / 0바이트·글 원본으로 인코딩 | **통과 + 고침**: 각각 "원본 없음"·"손상된 원본" 안내 | 같은 곳 |
| 손상된 `.dadumi` (JSON 아님, null, 배열, 잘린 글, 이진, 다른 앱, 이상한 숫자·구간·곡, 2000단계 중첩) | **통과**: 모두 읽을 수 있는 오류 또는 조용한 정리, 던지는 예외 없음 | `queueFault.test.ts` |
| 이전·미래 버전 스키마 (0, 2, 99, "1", null) | **통과**: 버전을 알리며 거부. 예전 이름(MiniCut)은 받음 | 같은 곳 |
| 손상된 큐 JSON (빈 글, null, 객체, 잘린 JSON, 이진, 불러오기 실패) | **통과**: 빈 큐로 시작 | 같은 곳 |
| 큐에 쓰레기 항목이 섞인 경우 | **고침**: 항목 하나만 깨져도 정상 작업까지 모두 사라졌음 → 작업 모양이 맞는 것만 살림 | 같은 곳 (재현 후 고침) |
| 인코딩 중 ffmpeg `kill -9` | **통과 + 고침**: 시그널 9로 끝나고 최종 이름 파일 없음. 앱이 받는 오류 글이 비어 있던 것을 "ffmpeg가 비정상 종료했습니다 (signal 9)"로 | `e2e-fault.test.ts`, `failure_text_names_the_signal_when_stderr_is_empty` |
| 앱 `kill -9` 뒤 고아 ffmpeg·`.part` | **통과**: 실제 ffmpeg 인코딩(10분짜리, 느린 프리셋)이 앱 역할 프로세스가 죽은 뒤 8초 안에 종료(시그널 9)되고 `.part`가 지워짐. ffmpeg만 죽으면 감시 프로세스는 `.part`를 건드리지 않음(지우는 것은 앱의 실패 처리) | `real_ffmpeg_is_reaped_and_part_removed_when_app_is_killed`, `reaper_ends_quietly_when_ffmpeg_is_killed_but_app_lives` |
| 한글 파일 이름이 stderr에 있을 때 | **재현 + 고침**: 예전 슬라이스는 `byte index … is not a char boundary`로 panic (시험이 이를 기록) | `old_byte_slice_panics_on_multibyte_text`, `tail_str_never_splits_a_character` |
| 깨진 UTF-8 stderr로 파이프가 막힘 | **재현 + 고침**: 예전 방식은 첫 깨진 줄에서 읽기를 멈춤(시험이 기록), 새 방식은 300KB를 다 비우고 자식이 끝남 | `lossy_lines_keep_reading_after_invalid_utf8`, `child_with_invalid_utf8_stderr_is_drained_and_exits` |
| 잠금 독(poison) 연쇄 | **재현 + 고침** | `poisoned_lock_does_not_cascade` |

### 7.3 알려진 한계·하지 못한 것
- 실제 앱 전체(GUI+MCP)에서의 종합 장애 시험(`scripts/fault-app.py`)은 만들지 못했다. `render`의 실패 후 `.part` 삭제·이름 바꾸기 실패 경로는 `AppHandle`이 필요해 단위 시험이 어렵고, 코드 읽기와 위 구성요소별 시험으로만 확인했다 → 5단계 soak 하네스(MCP로 앱을 조작)에서 함께 다룬다.
- NAS·SD카드가 인코딩 중 실제로 빠지는 상황은 하드웨어가 있어야 해서 재현하지 못했다 (오류 문장 분류만 시험).
- "빠른 썸네일"은 키프레임이 영상 맨 앞 하나뿐인 영상(아주 긴 GOP)에서 실패한다. 일반 썸네일은 정상이고 화면은 계속 동작한다. 카메라 영상은 키프레임이 자주 있어 영향이 작다.
- 오류 안내 문구(`queue.hint.*`)는 ffmpeg 영어 원문을 정규식으로 알아본다. ffmpeg가 문구를 바꾸면 안내가 안 뜰 뿐 오류 원문은 그대로 보인다.

## 8. soak 실행 방법과 결과 분석 (5단계)

### 준비 (한 번)
```bash
cd app
python3 scripts/soak.py --minutes 1 --build   # 프런트(dist)를 만들고 화면이 들어간 디버그 빌드를 만든 뒤 1분 시험
```
- 코드를 바꿨으면 `--build`로 다시 빌드한다 (`npm run build` + `cargo build --features tauri/custom-protocol`).
- ffmpeg가 PATH에 있어야 한다 (시험 영상을 `testsrc2`로 만듦). 작업 폴더 기본값 `/tmp/dadumi-soak`는 실행할 때마다 지워진다.

### 8시간 실행
```bash
cd app
caffeinate -i nohup python3 scripts/soak.py --minutes 480 --seed 1 > /tmp/dadumi-soak-8h.out 2>&1 &
# 끝나면
python3 scripts/soak-report.py            # /tmp/dadumi-soak/soak.csv 분석
```
- `caffeinate -i`로 잠자기를 막는다. 화면이 꺼지거나 잠겨도 되지만 앱 창이 닫히면 안 된다.
- 시드를 바꿔 여러 번(`--seed 2 --workdir /tmp/dadumi-soak2`) 돌리면 조작 순서가 달라진다. 24시간은 `--minutes 1440`.
- 중간에 보려면: `tail -f /tmp/dadumi-soak/soak.csv`, 또는 그 파일을 `soak-report.py`에 넘긴다(표본 10개 이상). 중단은 Ctrl-C(앱을 SIGTERM으로 끝내고 요약을 씀).

### 산출물 (`/tmp/dadumi-soak/`)
| 파일 | 내용 |
|---|---|
| `soak.csv` | 10초마다 한 줄: 시각, 경과 초, `rss_mb`, `fds`, `ffmpeg`, `log_bytes`, 큐 상태별 개수, 조작 수·거절 수, `warn`, `panic` |
| `soak-summary.json` | 크래시 여부, 조작 종류별 횟수, 거절 사유, 최종 WARN/PANIC, SIGTERM 뒤 `running.lock` 삭제 여부 |
| `crash.txt` | 앱이 죽었을 때만: 시각·종료 코드/시그널·`dadumi.log` 끝 60줄·`last-signal` |
| `home/Library/Logs/com.pathcosmos.dadumi/` | 앱 로그 전체 (이 시험 전용 HOME) |

### 결과를 읽는 방법
1. **종합 판정**(`soak-report.py` 마지막 줄)이 `평탄`이면 통과. `의심`이면 더 오래 돌리거나 시드를 바꿔 다시 확인. `누수`·`실패`면 아래로 원인을 좁힌다. 종료 코드 0/1로 스크립트에서도 쓸 수 있다.
2. **RSS**: 증가율보다 `시간당 기울기`를 본다. 8시간에 기울기가 계속 양수이고 마지막 10%가 중간(40~50%)보다 크면 누수. 처음 몇 분의 증가(캐시 채움)는 정상이므로 `--keep` 없이 다시 돌리거나 CSV의 앞부분을 잘라 비교한다.
3. **열린 파일 수**: 큐가 비는 순간에도 높게 남으면 닫지 않은 파일/소켓이다. 의심되면 시험 중 `lsof -p <앱 pid>`를 두 번 떠서 늘어난 항목(`.part`, `mcp.sock` 연결, 영상 파일)을 비교한다.
4. **자식 ffmpeg**: `q_running=0`인데 `ffmpeg>0`인 표본이 있으면 고아 프로세스(취소·재시도 경로의 정리 누락). 해당 시각을 CSV에서 찾아 `dadumi.log`의 같은 시각 줄을 본다.
5. **로그 크기**: 로테이션(1MB×5) 상한을 넘으면 누수. 상한 근처에서 평탄하면 정상(로테이션이 일하는 중).
6. **WARN**: `ffmpeg 실패 … 시그널 9`는 `cancel_job`이 돌던 ffmpeg를 죽인 정상 기록이다. 그 밖의 WARN·모든 PANIC은 로그에서 원인을 확인한다 (`grep -E " WARN | PANIC " .../dadumi.log*`).
7. **크래시**: `crash.txt`의 로그 끝과 `~/Library/Logs/DiagnosticReports`가 아니라 시험용 HOME 아래의 `.ips` 사본(2단계 수집기가 복사)을 함께 본다.
8. 합격 기준(4~5절): 24시간 크래시 0, RSS·열린 파일 수·자식 프로세스가 평탄. 8시간 결과는 이 문서 6절에 날짜·시드·판정과 함께 한 줄로 남긴다.

## 9. 1~6단계에서 발견·수정한 크래시와 재발 방지 테스트 (2026-12-03 정리)

"크래시"는 앱이 죽거나 멈추는 것 + 죽을 수 있는 경로 + 죽음을 못 알아보던 것을 모두 포함한다. 수정한 순서대로.

| # | 단계 | 문제 | 터지는 조건 | 수정 | 재발 방지 테스트 |
|---|---|---|---|---|---|
| 1 | 1 | 비정상 종료를 알 방법이 없음 (로그·panic 기록 없음) | 모든 종류의 크래시 | `diag.rs` 로그(1MB×5)·panic 훅·`running.lock`·프런트 `onerror`·ErrorBoundary | `diag.rs` 단위 5개, `diag.test.ts` 4개 |
| 2 | 2 | SIGTERM(로그아웃·시스템 종료)이 비정상 종료로 보임, 네이티브 크래시는 흔적 없음 | 시그널로 종료 | 시그널 처리기(`last-signal`), `.ips` 수집, 안내·진단 zip | `diag.rs` 단위 8개(시그널 파일·`.ips` 복사·마스킹·zip), 실제 `kill -SEGV`/`-TERM` 확인 |
| 3 | 3 | `text[len-4000..]` 바이트 슬라이스 panic | ffmpeg stderr의 한글·이모지 가운데에서 자름 | `tail_str`(글자 경계) | `old_byte_slice_panics_on_multibyte_text`, `tail_str_never_splits_a_character` |
| 4 | 3 | `lock().unwrap()` 독(poison) 연쇄로 앱을 끌 수 없음 | 잠금을 쥔 스레드의 panic | `lock_safe()` 44곳 | `poisoned_lock_does_not_cascade` |
| 5 | 3 | 깨진 UTF-8 stderr에서 읽기가 멈춰 ffmpeg가 파이프에 막힘 | NAS·옛 인코딩 파일 이름 | `lines_lossy` | `lossy_lines_keep_reading_after_invalid_utf8`, `child_with_invalid_utf8_stderr_is_drained_and_exits` |
| 6 | 3 | `measure_speed` 인덱스 panic (잠금 쥔 채) | 실행 수와 시리즈 수 불일치 | `get_mut` | 코드 읽기로만 확인 (재현 시험 없음) |
| 7 | 3 | 전체 길이 0일 때 진행률 inf·NaN | 길이 0 입력 | 0이면 0 | `fault_tests` 입력 행렬 |
| 8 | 3 | 손상 파일 오류가 내부 표시·경로 그대로 | 0바이트·잘린 파일 | `unreadable_media` | `fault_tests::media_faul…` (20개 파일 × 8개 기능) |
| 9 | 3 | ffmpeg가 시그널로 죽으면 오류 문구가 비어 있음 | `kill -9` | `failure_text` | `failure_text_names_the_signal_when_stderr_is_empty`, `e2e-fault.test.ts` |
| 10 | 3 | 큐 JSON에 쓰레기 항목 하나가 있으면 정상 작업까지 전부 사라짐 | 손상된 `queue.json` | 작업 모양이 맞는 것만 살림 (`isJobShape`) | `queueFault.test.ts` |
| 11 | 3 | 오디오만 있는 파일을 영상으로 넣으면 나중에 인코딩이 "스트림 없음"으로 실패 | 오디오 전용 .mp4 | 넣을 때 막고 음악 목록 안내 | 입력 행렬 + `App.tsx` 가드 |
| 12 | 3 | 디스크 가득·권한 없음·원본 없음 오류가 원문만 | 해당 환경 | `errorHint.ts` 안내 | `errorHint.test.ts`, `e2e-fault.test.ts` |
| 13 | 3 | 앱이 죽은 뒤 고아 ffmpeg·`.part`가 남는지 미확인 | 앱 `kill -9` | (이미 안전, 확인만) | `real_ffmpeg_is_reaped…` |
| 14 | 4 | `moveClip`이 컴파운드 구성원 하나만 옮겨 컴파운드가 흩어짐 | 컴파운드 구성원 이동 (현재 UI는 `moveUnit`만 써서 화면에선 닿지 않음) | 컴파운드 전체를 한 단위로 이동 | `editFuzzRegression.test.ts`, 시드 20개 × 500단계 퍼즈 (`editFuzz.test.ts`) |
| 15 | 5 | (발견 없음) 30분 soak: 크래시 0·PANIC 0·WARN 2(의도한 `cancel_job`)·RSS +3.4%·종합 평탄 | – | – | `soak.py` + `soak-report.py` (수동 실행) |
| 16 | 6 | 릴리스 번들이 실제로 뜨는지·종료 후 흔적이 정상인지 보는 단계가 없음 | 서명·번들·ffmpeg 구성 실수 | `build-release.py` 스모크, `self_check`가 결과를 로그에 한 줄 남김 | `--smoke-only`로 언제든 재실행, 빌드가 실패 코드로 끝남 |

### 남은 위험

1. **8시간·24시간 soak 미실행** — 30분(시드 1)만 돌렸다. 느린 누수·로그 로테이션·장시간 NAS 경로는 못 봤다 (8절 명령으로 돌릴 것).
2. **WebView 메모리 미측정** — soak은 앱 프로세스 RSS만 잰다. 화면(WebKit WebContent) 쪽 누수·썸네일·프록시 캐시 한도(4단계 계획의 "4K 클립 다수 로드")는 측정하지 못했다.
3. **릴리스 크래시 리포트의 함수 이름 없음** — `strip = true`라 `.ips`·panic 백트레이스에 주소만 나온다. dSYM 보관 여부를 정하지 못했다 (정하면 `build-release.py`가 dSYM을 릴리스 옆에 남기게 할 것).
4. **실제 메모리 접근 오류는 시험하지 못함** — `kill -SEGV`로 보낸 시그널로만 처리기를 확인했다. 스택 넘침(대체 스택 없음)처럼 처리기가 못 도는 크래시는 `.ips`만 남는다.
5. **하드웨어 의존 장애 미재현** — NAS·SD카드가 인코딩 중 빠지는 경우, 오류 문장 분류만 시험했다. 7.3절의 앱 전체 장애 시험(`fault-app.py`)은 만들지 않았다.
6. **스모크의 범위** — 시작·`self_check`·종료만 본다. 인코딩·화면 조작은 하지 않고, 서명·공증된 번들이 다른 Mac(Gatekeeper)에서 열리는지는 사람이 해야 한다 (`publish-check.md` 9절 3번).
7. **오류 안내 정규식** — ffmpeg가 영어 문구를 바꾸면 안내가 안 뜬다 (원문은 그대로 보임).
8. **퍼즈 범위** — 음악·설정 변경은 다루지 않고, `removeClip`·`moveClip`은 화면에서 쓰이지 않는 코드다.

