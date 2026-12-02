//! 안정성 진단 (docs/stability-plan.md 1·2단계)
//!
//! - 로그: `~/Library/Logs/com.pathcosmos.dadumi/dadumi.log`, 1MB가 넘으면 `dadumi.1.log`…로 넘기고 5개만 둔다.
//! - panic: 훅에서 스레드·위치·메시지·백트레이스를 로그에 남긴다 (이후 원래 훅도 그대로 실행).
//! - 실행 마커: 시작할 때 `running.lock`을 만들고 정상 종료 때 지운다. 시작했을 때 남아 있으면 지난 실행이 비정상 종료.
//! - 시그널: SIGSEGV/SIGABRT/SIGBUS는 미리 열어 둔 `last-signal`에 "CRASH <번호>"만 쓰고 원래 동작으로 다시 보낸다.
//!   SIGTERM/SIGINT/SIGHUP은 "TERM <번호>"를 쓰고 마커를 지운 뒤 끝난다 (종료 요청이라 비정상 종료로 보지 않는다).
//!   시그널 처리기 안에서는 async-signal-safe 함수(open/read/write/close/unlink/sigaction/raise)만 쓴다.
//! - 비정상 종료 다음 실행: 로그에 남기고, macOS 크래시 리포트(.ips)를 찾아 `crash-reports/`로 복사하고, 화면에 안내한다.
//! - 진단 정보 내보내기: 로그·리포트·환경 정보를 zip으로 묶는다. 홈 경로는 `~`, 다른 사용자 폴더 이름은 `<user>`로 바꾼다.
//!   자동으로 어디에도 보내지 않는다.
//! - 쓰기 실패는 모두 조용히 넘어간다. 기록하려다 앱이 죽으면 안 된다.

use serde::Serialize;
use std::ffi::CString;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::raw::c_int;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::{Mutex, OnceLock};

const MAX_BYTES: u64 = 1_000_000;
/// 현재 로그 + 지난 로그 합쳐 이 개수만 둔다
const KEEP: usize = 5;
const LOG_NAME: &str = "dadumi.log";
const MARKER: &str = "running.lock";
/// 시그널 처리기가 쓰는 파일 ("CRASH 11", "TERM 15")
const SIG_FILE: &str = "last-signal";
/// 복사해 둔 macOS 크래시 리포트
const REPORTS: &str = "crash-reports";
const KEEP_REPORTS: usize = 10;
/// 화면에서 보낸 한 줄의 최대 길이
const MAX_EVENT_CHARS: usize = 8000;

const FATAL_SIGNALS: [c_int; 3] = [libc::SIGSEGV, libc::SIGABRT, libc::SIGBUS];
const TERM_SIGNALS: [c_int; 3] = [libc::SIGTERM, libc::SIGINT, libc::SIGHUP];

static DIR: OnceLock<PathBuf> = OnceLock::new();
static WRITE: Mutex<()> = Mutex::new(());
/// 다음 실행 안내 (화면이 한 번 가져가면 비운다)
static NOTICE: Mutex<Option<CrashInfo>> = Mutex::new(None);

// 시그널 처리기용: 처리기 안에서는 할당·잠금 없이 읽기만 한다
static SIG_FD: AtomicI32 = AtomicI32::new(-1);
static MARKER_C: OnceLock<CString> = OnceLock::new();
static PID_TEXT: OnceLock<Vec<u8>> = OnceLock::new();
static OLD_ACTIONS: OnceLock<Vec<(c_int, libc::sigaction)>> = OnceLock::new();

/// 지난 실행이 비정상 종료였을 때 화면에 보여 줄 정보
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashInfo {
    /// 끝나게 한 시그널 번호 (기록이 없으면 강제 종료·전원 등으로 모름)
    pub signal: Option<i32>,
    pub signal_name: Option<String>,
    /// 그 실행을 시작한 시각 (UTC)
    pub started: Option<String>,
    pub version: Option<String>,
}

/// 기본 로그 폴더 (tauri의 app_log_dir과 같은 곳)
pub fn default_dir() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Library/Logs/com.pathcosmos.dadumi"))
}

/// macOS가 크래시 리포트(.ips)를 두는 곳
fn report_dirs() -> Vec<PathBuf> {
    let Some(home) = std::env::var_os("HOME") else { return vec![] };
    let d = PathBuf::from(home).join("Library/Logs/DiagnosticReports");
    vec![d.join("Retired"), d]
}

/// 시작할 때 한 번: 지난 실행 확인, 마커·시그널 파일 준비, panic 훅과 시그널 처리기, 종료 처리 등록
pub fn init(dir: PathBuf) {
    let _ = fs::create_dir_all(&dir);
    if DIR.set(dir.clone()).is_err() {
        return;
    }
    let own = std::process::id();
    let prev = check_marker(&dir, own, pid_alive);
    let last_sig = fs::read_to_string(dir.join(SIG_FILE)).ok().and_then(|t| parse_signal(&t));
    write_marker(&dir);
    open_signal_file(&dir);
    install_panic_hook();
    install_signal_handlers(&dir);
    unsafe {
        libc::atexit(at_exit);
    }
    log("INFO", &format!("시작 v{} pid={own}", env!("CARGO_PKG_VERSION")));
    match (prev, last_sig) {
        (Some(m), sig) => {
            let info = crash_info(&m, sig);
            let how = match &info.signal_name {
                Some(n) => format!("시그널 {n}"),
                None => "시그널 기록 없음 (강제 종료·전원 차단·메모리 부족 등)".to_string(),
            };
            log("WARN", &format!("지난 실행이 정상 종료되지 않았음: {how} (마커: {})", m.replace('\n', " ")));
            *NOTICE.lock().unwrap_or_else(|e| e.into_inner()) = Some(info);
            // 크래시 리포트는 macOS가 몇 초 뒤에 쓰므로 잠시 기다리며 찾는다
            if let Some(pid) = marker_fields(&m).0 {
                let since = marker_fields(&m).1.unwrap_or(0);
                let dest = dir.join(REPORTS);
                std::thread::spawn(move || {
                    collect_reports(&report_dirs(), &dest, pid, since, 13, std::time::Duration::from_secs(5));
                });
            }
        }
        (None, Some((SigKind::Term, n))) => log("INFO", &format!("지난 실행은 종료 요청({})으로 끝남", signal_name(n))),
        _ => {}
    }
}

/// 정상 종료 표시 (RunEvent::Exit, atexit에서 부른다)
pub fn clean_exit() {
    let Some(dir) = DIR.get() else { return };
    let marker = dir.join(MARKER);
    // 다른(새로 뜬) 실행이 덮어쓴 마커는 건드리지 않는다
    if marker_fields_path(&marker) == Some(std::process::id()) {
        let _ = fs::remove_file(&marker);
        log("INFO", "정상 종료");
    }
}

extern "C" fn at_exit() {
    clean_exit();
}

fn pid_alive(pid: u32) -> bool {
    unsafe { libc::kill(pid as i32, 0) == 0 }
}

fn marker_fields_path(path: &Path) -> Option<u32> {
    marker_fields(&fs::read_to_string(path).ok()?).0
}

/// 마커 내용 → (pid, 시작 유닉스 초). 형식: pid / ISO 시각 / v버전 / 유닉스 초
fn marker_fields(text: &str) -> (Option<u32>, Option<u64>) {
    let mut l = text.lines();
    let pid = l.next().and_then(|s| s.trim().parse().ok());
    let secs = l.nth(2).and_then(|s| s.trim().parse().ok());
    (pid, secs)
}

/// 마커가 남아 있고 그 프로세스가 지금 없으면 비정상 종료. 내용을 돌려준다.
fn check_marker(dir: &Path, own_pid: u32, alive: impl Fn(u32) -> bool) -> Option<String> {
    let text = fs::read_to_string(dir.join(MARKER)).ok()?;
    let pid = marker_fields(&text).0?;
    if pid == own_pid || alive(pid) {
        // 같은 프로세스이거나 다른 Dadumi가 아직 실행 중 (업데이트 후 재시작 때 옛 프로세스가 잠깐 남는 경우 포함)
        return None;
    }
    Some(text.trim().to_string())
}

fn write_marker(dir: &Path) {
    let now = unix_secs();
    let text = format!("{}\n{}\nv{}\n{now}\n", std::process::id(), iso(now), env!("CARGO_PKG_VERSION"));
    let _ = fs::write(dir.join(MARKER), text);
}

fn crash_info(marker: &str, sig: Option<(SigKind, i32)>) -> CrashInfo {
    let mut l = marker.lines().skip(1);
    let started = l.next().map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let version = l.next().map(|s| s.trim().trim_start_matches('v').to_string()).filter(|s| !s.is_empty());
    let signal = sig.map(|(_, n)| n);
    CrashInfo { signal, signal_name: signal.map(signal_name), started, version }
}

// ───────── 시그널 ─────────

#[derive(Clone, Copy, Debug, PartialEq)]
enum SigKind {
    Crash,
    Term,
}

/// `last-signal`의 마지막 줄 ("CRASH 11" / "TERM 15")
fn parse_signal(text: &str) -> Option<(SigKind, i32)> {
    let line = text.lines().rev().find(|l| !l.trim().is_empty())?;
    let (kind, n) = line.trim().split_once(' ')?;
    let kind = match kind {
        "CRASH" => SigKind::Crash,
        "TERM" => SigKind::Term,
        _ => return None,
    };
    Some((kind, n.trim().parse().ok()?))
}

pub fn signal_name(n: i32) -> String {
    let name = match n {
        libc::SIGSEGV => "SIGSEGV",
        libc::SIGABRT => "SIGABRT",
        libc::SIGBUS => "SIGBUS",
        libc::SIGTERM => "SIGTERM",
        libc::SIGINT => "SIGINT",
        libc::SIGHUP => "SIGHUP",
        libc::SIGKILL => "SIGKILL",
        _ => return format!("시그널 {n}"),
    };
    format!("{name}({n})")
}

fn open_signal_file(dir: &Path) {
    let Ok(path) = CString::new(dir.join(SIG_FILE).to_string_lossy().as_bytes()) else { return };
    let fd = unsafe { libc::open(path.as_ptr(), libc::O_WRONLY | libc::O_CREAT | libc::O_TRUNC | libc::O_APPEND | libc::O_CLOEXEC, 0o644) };
    if fd >= 0 {
        SIG_FD.store(fd, Ordering::SeqCst);
    }
}

fn install_signal_handlers(dir: &Path) {
    if let Ok(c) = CString::new(dir.join(MARKER).to_string_lossy().as_bytes()) {
        let _ = MARKER_C.set(c);
    }
    let _ = PID_TEXT.set(std::process::id().to_string().into_bytes());
    let mut olds = Vec::new();
    unsafe {
        for &sig in &FATAL_SIGNALS {
            let mut old: libc::sigaction = std::mem::zeroed();
            // SA_ONSTACK: 스택 넘침으로 난 SIGSEGV도 대체 스택에서 처리. SA_NODEFER: 처리기 안의 raise가 바로 전달되게
            if set_handler(sig, on_fatal as extern "C" fn(c_int) as usize, libc::SA_ONSTACK | libc::SA_NODEFER, &mut old) {
                olds.push((sig, old));
            }
        }
        for &sig in &TERM_SIGNALS {
            let mut old: libc::sigaction = std::mem::zeroed();
            // 무시하도록 설정돼 있던 시그널(예: nohup의 SIGHUP)은 그대로 둔다
            if libc::sigaction(sig, std::ptr::null(), &mut old) == 0 && old.sa_sigaction == libc::SIG_IGN {
                continue;
            }
            set_handler(sig, on_term as extern "C" fn(c_int) as usize, libc::SA_NODEFER, &mut old);
        }
    }
    let _ = OLD_ACTIONS.set(olds);
}

unsafe fn set_handler(sig: c_int, handler: usize, flags: c_int, old: &mut libc::sigaction) -> bool {
    unsafe {
        let mut act: libc::sigaction = std::mem::zeroed();
        act.sa_sigaction = handler;
        act.sa_flags = flags;
        libc::sigemptyset(&mut act.sa_mask);
        libc::sigaction(sig, &act, old) == 0
    }
}

/// "<prefix><번호>\n"을 시그널 파일에 쓴다 (할당 없음)
fn write_sig(prefix: &[u8], sig: c_int) {
    let fd = SIG_FD.load(Ordering::Relaxed);
    if fd < 0 {
        return;
    }
    let mut buf = [0u8; 32];
    let mut n = 0;
    for &b in prefix {
        buf[n] = b;
        n += 1;
    }
    let mut digits = [0u8; 12];
    let mut d = 0;
    let mut v = sig.unsigned_abs();
    loop {
        digits[d] = b'0' + (v % 10) as u8;
        d += 1;
        v /= 10;
        if v == 0 {
            break;
        }
    }
    while d > 0 {
        d -= 1;
        buf[n] = digits[d];
        n += 1;
    }
    buf[n] = b'\n';
    n += 1;
    unsafe {
        libc::write(fd, buf.as_ptr().cast(), n);
        libc::fsync(fd);
    }
}

/// 이 프로세스가 만든 마커면 지운다 (open/read/close/unlink만 사용)
fn remove_own_marker() {
    let (Some(path), Some(pid)) = (MARKER_C.get(), PID_TEXT.get()) else { return };
    unsafe {
        let fd = libc::open(path.as_ptr(), libc::O_RDONLY | libc::O_CLOEXEC);
        if fd < 0 {
            return;
        }
        let mut buf = [0u8; 24];
        let n = libc::read(fd, buf.as_mut_ptr().cast(), buf.len());
        libc::close(fd);
        if n > pid.len() as isize && buf[..pid.len()] == pid[..] && buf[pid.len()] == b'\n' {
            libc::unlink(path.as_ptr());
        }
    }
}

extern "C" fn on_fatal(sig: c_int) {
    write_sig(b"CRASH ", sig);
    unsafe {
        // 원래 처리기(예: Rust의 스택 넘침 감지)에 넘기고, 그래도 살아 있으면 기본 동작으로 끝낸다.
        // 기본 동작으로 끝나야 macOS가 크래시 리포트(.ips)를 남긴다.
        if let Some(olds) = OLD_ACTIONS.get() {
            if let Some((_, old)) = olds.iter().find(|(s, _)| *s == sig) {
                libc::sigaction(sig, old, std::ptr::null_mut());
                if old.sa_sigaction != libc::SIG_DFL && old.sa_sigaction != libc::SIG_IGN {
                    libc::raise(sig);
                }
            }
        }
        libc::signal(sig, libc::SIG_DFL);
        libc::raise(sig);
    }
}

extern "C" fn on_term(sig: c_int) {
    write_sig(b"TERM ", sig);
    remove_own_marker();
    unsafe {
        // ffmpeg 자식은 감시 프로세스(spawn_reaper)가 앱이 사라진 것을 보고 끝내고 임시 파일을 지운다
        libc::signal(sig, libc::SIG_DFL);
        libc::raise(sig);
    }
}

// ───────── macOS 크래시 리포트 ─────────

/// .ips 본문에서 "pid" : N 을 찾는다
fn ips_pid(text: &str) -> Option<u32> {
    for (i, _) in text.match_indices("\"pid\"") {
        let rest = text[i + 5..].trim_start();
        let rest = rest.strip_prefix(':')?.trim_start();
        let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
        if let Ok(p) = digits.parse() {
            return Some(p);
        }
    }
    None
}

/// Dadumi의 그 프로세스(pid)가 남긴 .ips (시작 시각 이후에 만들어진 것)
fn find_reports(dirs: &[PathBuf], pid: u32, since: u64) -> Vec<PathBuf> {
    let mut found = Vec::new();
    for d in dirs {
        let Ok(rd) = fs::read_dir(d) else { continue };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_lowercase();
            if !(name.starts_with("dadumi") && name.ends_with(".ips")) {
                continue;
            }
            let fresh = e
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .is_some_and(|t| t.as_secs() + 5 >= since);
            if fresh && fs::read_to_string(e.path()).ok().and_then(|t| ips_pid(&t)) == Some(pid) {
                found.push(e.path());
            }
        }
    }
    found
}

/// 크래시 리포트를 찾아 dest로 복사한다. 못 찾으면 interval마다 다시 보고, 끝내 없으면 로그에 남긴다.
fn collect_reports(dirs: &[PathBuf], dest: &Path, pid: u32, since: u64, attempts: u32, interval: std::time::Duration) -> Vec<PathBuf> {
    for i in 0..attempts.max(1) {
        let found = find_reports(dirs, pid, since);
        if !found.is_empty() {
            let _ = fs::create_dir_all(dest);
            let mut copied = Vec::new();
            for f in found {
                let to = dest.join(f.file_name().unwrap_or_default());
                if fs::copy(&f, &to).is_ok() {
                    log("INFO", &format!("크래시 리포트 복사: {}", to.file_name().unwrap_or_default().to_string_lossy()));
                    copied.push(to);
                }
            }
            prune_reports(dest, KEEP_REPORTS);
            return copied;
        }
        if i + 1 < attempts {
            std::thread::sleep(interval);
        }
    }
    log("INFO", &format!("크래시 리포트(.ips)를 찾지 못함 (pid {pid}) — macOS가 리포트를 남기지 않았거나 아직 쓰지 않았음"));
    Vec::new()
}

/// 오래된 리포트부터 지워 keep개만 남긴다
fn prune_reports(dir: &Path, keep: usize) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    let mut files: Vec<(std::time::SystemTime, PathBuf)> =
        rd.flatten().filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path()))).collect();
    files.sort();
    let extra = files.len().saturating_sub(keep);
    for (_, p) in files.into_iter().take(extra) {
        let _ = fs::remove_file(p);
    }
}

// ───────── panic ─────────

fn install_panic_hook() {
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let thread = std::thread::current();
        let name = thread.name().unwrap_or("<이름 없음>");
        let loc = info.location().map(|l| format!("{}:{}", l.file(), l.line())).unwrap_or_default();
        let payload = info.payload();
        let msg = payload.downcast_ref::<&str>().map(|s| s.to_string()).or_else(|| payload.downcast_ref::<String>().cloned()).unwrap_or_default();
        let bt = std::backtrace::Backtrace::force_capture();
        log("PANIC", &format!("thread={name} at {loc}: {msg}\n{bt}"));
        prev(info);
    }));
}

// ───────── 로그 ─────────

/// 로그 한 줄(여러 줄 가능)을 덧붙인다. 폴더가 정해지지 않았으면(init 전, 테스트) 아무것도 하지 않는다.
pub fn log(level: &str, msg: &str) {
    if let Some(dir) = DIR.get() {
        write_line(dir, level, msg);
    }
}

fn write_line(dir: &Path, level: &str, msg: &str) {
    let msg = mask_home(msg);
    let line = format!("{} {level} {msg}\n", iso(unix_secs()));
    // 다른 스레드가 panic하다 독이 된 잠금이어도 쓴다
    let _g = WRITE.lock().unwrap_or_else(|e| e.into_inner());
    let path = dir.join(LOG_NAME);
    if fs::metadata(&path).is_ok_and(|m| m.len() >= MAX_BYTES) {
        rotate(dir);
    }
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(&path) {
        let _ = f.write_all(line.as_bytes());
    }
}

fn rotated(dir: &Path, i: usize) -> PathBuf {
    dir.join(format!("dadumi.{i}.log"))
}

/// dadumi.log → .1, .1 → .2 … 가장 오래된 것은 밀려 사라진다
fn rotate(dir: &Path) {
    for i in (1..KEEP - 1).rev() {
        let _ = fs::rename(rotated(dir, i), rotated(dir, i + 1));
    }
    let _ = fs::rename(dir.join(LOG_NAME), rotated(dir, 1));
}

fn mask_home(s: &str) -> String {
    match std::env::var("HOME") {
        Ok(h) if h.len() > 1 => s.replace(&h, "~"),
        _ => s.to_string(),
    }
}

/// 내보낼 때: 홈 경로는 `~`로, 남은 `/Users/<이름>`은 `/Users/<user>`로 (Shared는 그대로).
/// .ips(JSON)는 경로를 `\/Users\/이름`처럼 이스케이프해 쓰므로 그 형식도 바꾼다.
pub fn mask_for_export(s: &str) -> String {
    let home = std::env::var("HOME").unwrap_or_default();
    let mut s = mask_home(s);
    if home.len() > 1 {
        s = s.replace(&home.replace('/', "\\/"), "~");
    }
    let s = mask_users(&s, "/Users/");
    mask_users(&s, "\\/Users\\/")
}

fn mask_users(s: &str, prefix: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find(prefix) {
        out.push_str(&rest[..i + prefix.len()]);
        rest = &rest[i + prefix.len()..];
        let end = rest.find(|c: char| c == '/' || c == '\\' || c == '"' || c == '\'' || c.is_whitespace()).unwrap_or(rest.len());
        let name = &rest[..end];
        // Shared, 이미 가린 것(<user>), macOS가 가린 것(USER)은 그대로
        if name.is_empty() || name == "Shared" || name == "USER" || name == "<user>" {
            out.push_str(name);
        } else {
            out.push_str("<user>");
        }
        rest = &rest[end..];
    }
    out.push_str(rest);
    out
}

fn unix_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// 유닉스 초 → "2026-12-02T09:30:00Z" (UTC)
fn iso(secs: u64) -> String {
    let (days, rem) = ((secs / 86_400) as i64, secs % 86_400);
    // 날짜 계산: Howard Hinnant의 civil_from_days
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", rem / 3600, rem % 3600 / 60, rem % 60)
}

/// 화면(프런트)에서 보내는 기록. 수준은 ERROR/WARN/INFO 중 하나로 고정하고 길이를 제한한다.
#[tauri::command]
pub fn log_event(level: String, message: String) {
    let level = match level.as_str() {
        "ERROR" | "WARN" | "INFO" => level.as_str(),
        _ => "INFO",
    };
    let msg: String = message.chars().take(MAX_EVENT_CHARS).collect();
    log(level, &format!("[화면] {msg}"));
}

/// 지난 실행이 비정상 종료였으면 그 정보 (한 번만 돌려준다)
#[tauri::command]
pub fn crash_notice() -> Option<CrashInfo> {
    NOTICE.lock().unwrap_or_else(|e| e.into_inner()).take()
}

/// ffmpeg 인자에서 경로는 파일 이름만 남기고 길이를 줄인다 (로그에 긴 경로·개인 폴더 이름이 쌓이지 않게)
pub fn redact_args(args: &[String]) -> String {
    let parts: Vec<String> = args
        .iter()
        .map(|a| if a.starts_with('/') { format!("…/{}", a.rsplit('/').next().unwrap_or("")) } else { a.clone() })
        .collect();
    let s = parts.join(" ");
    if s.chars().count() > 600 { s.chars().take(600).collect::<String>() + "…" } else { s }
}

/// ffmpeg가 정상(0)이 아니게 끝났을 때: 종료 코드 또는 시그널, 인자, stderr 끝부분을 남긴다
pub fn ffmpeg_failed(context: &str, status: &std::process::ExitStatus, args: &[String], tail: &str) {
    use std::os::unix::process::ExitStatusExt;
    let how = match (status.code(), status.signal()) {
        (Some(c), _) => format!("종료 코드 {c}"),
        (None, Some(s)) => format!("시그널 {s}"),
        _ => "알 수 없음".to_string(),
    };
    log("WARN", &format!("ffmpeg 실패 [{context}] {how}\n  인자: {}\n  stderr 끝: {}", redact_args(args), tail.replace('\n', " / ")));
}

// ───────── 진단 정보 내보내기 ─────────

/// 로그 폴더의 로그·시그널 기록·크래시 리포트와 환경 정보(info)를 out(.zip)으로 묶는다.
/// 모든 글은 mask_for_export를 거친다. zip은 macOS 기본 도구 ditto로 만든다.
pub fn build_zip(log_dir: &Path, out: &Path, info: &str) -> Result<(), String> {
    if out.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("zip")) != Some(true) {
        return Err("zip 파일 이름이 아닙니다".into());
    }
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let work = std::env::temp_dir().join(format!("dadumi-diag-{}-{nanos}", std::process::id()));
    let stage = work.join("Dadumi-diagnostics");
    let res = (|| -> Result<(), String> {
        fs::create_dir_all(stage.join(REPORTS)).map_err(|e| e.to_string())?;
        let copy_masked = |from: &Path, to: &Path| -> Result<(), String> {
            let bytes = fs::read(from).map_err(|e| e.to_string())?;
            fs::write(to, mask_for_export(&String::from_utf8_lossy(&bytes))).map_err(|e| e.to_string())
        };
        if let Ok(rd) = fs::read_dir(log_dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().into_owned();
                if name.ends_with(".log") {
                    copy_masked(&e.path(), &stage.join(&name))?;
                } else if name == SIG_FILE {
                    copy_masked(&e.path(), &stage.join("last-signal.txt"))?;
                }
            }
        }
        if let Ok(rd) = fs::read_dir(log_dir.join(REPORTS)) {
            for e in rd.flatten() {
                copy_masked(&e.path(), &stage.join(REPORTS).join(e.file_name()))?;
            }
        }
        fs::write(stage.join("info.txt"), mask_for_export(info)).map_err(|e| e.to_string())?;
        if out.exists() {
            fs::remove_file(out).map_err(|e| e.to_string())?;
        }
        let st = std::process::Command::new("/usr/bin/ditto")
            // 확장 속성·리소스 포크(._ 파일)는 넣지 않는다
            .args(["-c", "-k", "--norsrc", "--noextattr", "--noacl", "--noqtn", "--keepParent"])
            .arg(&stage)
            .arg(out)
            .status()
            .map_err(|e| e.to_string())?;
        if !st.success() {
            return Err(format!("ditto {st}"));
        }
        Ok(())
    })();
    let _ = fs::remove_dir_all(&work);
    if res.is_ok() {
        log("INFO", &format!("진단 정보 내보냄: {}", out.file_name().unwrap_or_default().to_string_lossy()));
    }
    res
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("dadumi-diag-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn iso_formats_known_dates() {
        assert_eq!(iso(0), "1970-01-01T00:00:00Z");
        assert_eq!(iso(1_785_000_000), "2026-07-25T17:20:00Z");
        // 윤일
        assert_eq!(iso(1_709_164_800), "2024-02-29T00:00:00Z");
    }

    #[test]
    fn log_rotates_and_keeps_limited_files() {
        let d = tmp("rotate");
        let big = "x".repeat(300_000);
        for _ in 0..40 {
            write_line(&d, "INFO", &big);
        }
        let names: Vec<String> = fs::read_dir(&d).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
        assert!(names.contains(&"dadumi.log".to_string()));
        assert!(names.contains(&"dadumi.4.log".to_string()));
        assert!(!names.contains(&"dadumi.5.log".to_string()), "{names:?}");
        assert_eq!(names.len(), KEEP);
        // 현재 로그는 한도를 크게 넘지 않는다
        assert!(fs::metadata(d.join(LOG_NAME)).unwrap().len() < MAX_BYTES + 400_000);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn marker_detects_dead_previous_run_only() {
        let d = tmp("marker");
        assert_eq!(check_marker(&d, 10, |_| false), None, "마커 없음");
        fs::write(d.join(MARKER), "4242\n2026-12-01T00:00:00Z\nv0.1.5\n1764547200\n").unwrap();
        let crashed = check_marker(&d, 10, |_| false);
        assert!(crashed.as_deref().is_some_and(|s| s.starts_with("4242")), "죽은 프로세스의 마커는 비정상 종료");
        assert_eq!(marker_fields(crashed.as_deref().unwrap()), (Some(4242), Some(1_764_547_200)));
        assert_eq!(check_marker(&d, 10, |_| true), None, "아직 실행 중인 다른 앱");
        assert_eq!(check_marker(&d, 4242, |_| false), None, "내 마커");
        fs::write(d.join(MARKER), "쓰레기").unwrap();
        assert_eq!(check_marker(&d, 10, |_| false), None, "깨진 마커는 무시");
        // 1단계 형식(유닉스 초 없음)도 읽는다
        assert_eq!(marker_fields("77\n2026-12-01T00:00:00Z\nv0.1.5\n"), (Some(77), None));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn crash_info_from_marker_and_signal() {
        let m = "4242\n2026-12-01T00:00:00Z\nv0.1.5\n1764547200";
        let i = crash_info(m, Some((SigKind::Crash, 11)));
        assert_eq!(i.signal, Some(11));
        assert_eq!(i.signal_name.as_deref(), Some("SIGSEGV(11)"));
        assert_eq!(i.started.as_deref(), Some("2026-12-01T00:00:00Z"));
        assert_eq!(i.version.as_deref(), Some("0.1.5"));
        assert_eq!(crash_info(m, None).signal, None);
    }

    #[test]
    fn signal_file_parsing() {
        assert_eq!(parse_signal("CRASH 11\n"), Some((SigKind::Crash, 11)));
        assert_eq!(parse_signal("CRASH 6\nTERM 15\n\n"), Some((SigKind::Term, 15)), "마지막 줄");
        assert_eq!(parse_signal(""), None);
        assert_eq!(parse_signal("??? 1"), None);
    }

    #[test]
    fn write_sig_formats_without_allocation() {
        let d = tmp("sigfile");
        open_signal_file(&d);
        write_sig(b"CRASH ", libc::SIGSEGV);
        write_sig(b"TERM ", 15);
        let fd = SIG_FD.swap(-1, Ordering::SeqCst);
        unsafe { libc::close(fd) };
        let text = fs::read_to_string(d.join(SIG_FILE)).unwrap();
        assert_eq!(text, format!("CRASH {}\nTERM 15\n", libc::SIGSEGV));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn finds_only_this_process_reports_and_copies_them() {
        let src = tmp("ips-src");
        let dest = tmp("ips-dest").join(REPORTS);
        let ips = |pid: u32| format!("{{\"app_name\":\"dadumi\",\"bug_type\":\"309\"}}\n{{\n  \"uptime\" : 100,\n  \"pid\" : {pid},\n  \"procPath\" : \"/x\"\n}}");
        fs::write(src.join("dadumi-2026-12-02-120000.ips"), ips(4242)).unwrap();
        fs::write(src.join("dadumi-2026-12-02-120100.ips"), ips(9999)).unwrap();
        fs::write(src.join("Other-2026-12-02-120000.ips"), ips(4242)).unwrap();
        assert_eq!(ips_pid(&ips(4242)), Some(4242));
        let got = collect_reports(&[src.clone()], &dest, 4242, 0, 1, std::time::Duration::ZERO);
        assert_eq!(got.len(), 1);
        assert!(dest.join("dadumi-2026-12-02-120000.ips").exists());
        // 시작 시각보다 오래된 리포트는 그 실행의 것이 아니다
        assert!(find_reports(&[src.clone()], 4242, unix_secs() + 3600).is_empty());
        // 없으면 빈 목록 (기다리지 않게 1회)
        assert!(collect_reports(&[src.clone()], &dest, 1, 0, 1, std::time::Duration::ZERO).is_empty());
        let _ = fs::remove_dir_all(&src);
        let _ = fs::remove_dir_all(dest.parent().unwrap());
    }

    #[test]
    fn prune_keeps_newest_reports() {
        let d = tmp("prune");
        for i in 0..5 {
            let p = d.join(format!("dadumi-{i}.ips"));
            fs::write(&p, "x").unwrap();
            let t = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000 + i);
            fs::File::options().write(true).open(&p).unwrap().set_modified(t).unwrap();
        }
        prune_reports(&d, 2);
        let mut names: Vec<String> = fs::read_dir(&d).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
        names.sort();
        assert_eq!(names, vec!["dadumi-3.ips", "dadumi-4.ips"]);
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn export_masks_user_folders() {
        assert_eq!(mask_for_export("/Users/alice/Movies/a.mov and /Users/Shared/x"), "/Users/<user>/Movies/a.mov and /Users/Shared/x");
        assert_eq!(mask_for_export("\"path\":\"/Users/bob\""), "\"path\":\"/Users/<user>\"");
        assert_eq!(mask_for_export(r#""procPath" : "\/Users\/dave\/x""#), r#""procPath" : "\/Users\/<user>\/x""#);
        assert_eq!(mask_for_export(r#""\/Users\/USER\/*""#), r#""\/Users\/USER\/*""#);
        let home = std::env::var("HOME").unwrap_or_default();
        if home.starts_with("/Users/") {
            assert_eq!(mask_for_export(&format!("{home}/x")), "~/x");
        }
    }

    #[test]
    fn build_zip_collects_masked_files() {
        let d = tmp("zip");
        let home = std::env::var("HOME").unwrap_or_else(|_| "/Users/someone".into());
        fs::write(d.join(LOG_NAME), format!("열기 {home}/Movies/a.mov\n")).unwrap();
        fs::write(d.join(SIG_FILE), "CRASH 11\n").unwrap();
        fs::write(d.join(MARKER), "1\n").unwrap();
        fs::create_dir_all(d.join(REPORTS)).unwrap();
        fs::write(d.join(REPORTS).join("dadumi-x.ips"), "\"procPath\" : \"/Users/carol/Applications/Dadumi.app\"").unwrap();
        let out = d.join("out.zip");
        assert!(build_zip(&d, &d.join("out.txt"), "").is_err(), "zip이 아닌 이름");
        build_zip(&d, &out, &format!("ffmpeg: {home}/bin/ffmpeg")).unwrap();
        let x = d.join("x");
        let st = std::process::Command::new("/usr/bin/ditto").args(["-x", "-k"]).arg(&out).arg(&x).status().unwrap();
        assert!(st.success());
        let root = x.join("Dadumi-diagnostics");
        let log = fs::read_to_string(root.join(LOG_NAME)).unwrap();
        assert!(log.contains("~/Movies/a.mov") && !log.contains(&home), "{log}");
        assert_eq!(fs::read_to_string(root.join("last-signal.txt")).unwrap(), "CRASH 11\n");
        assert!(!root.join(MARKER).exists(), "마커는 넣지 않는다");
        assert!(fs::read_to_string(root.join(REPORTS).join("dadumi-x.ips")).unwrap().contains("/Users/<user>/Applications"));
        assert!(fs::read_to_string(root.join("info.txt")).unwrap().contains("~/bin/ffmpeg"));
        let listing = std::process::Command::new("/usr/bin/unzip").arg("-l").arg(&out).output().unwrap();
        assert!(!String::from_utf8_lossy(&listing.stdout).contains("/._"), "._ 파일 없음");
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn redact_keeps_only_file_names() {
        let args: Vec<String> = ["-i", "/Users/someone/Movies/trip/a.mov", "-y", "/Volumes/NAS/out/b.mp4.part"].iter().map(|s| s.to_string()).collect();
        assert_eq!(redact_args(&args), "-i …/a.mov -y …/b.mp4.part");
        let long = vec!["x".repeat(2000)];
        assert!(redact_args(&long).chars().count() <= 601);
    }

    #[test]
    fn write_line_masks_home_dir() {
        let d = tmp("mask");
        let home = std::env::var("HOME").unwrap_or_default();
        if home.len() > 1 {
            write_line(&d, "INFO", &format!("열기 {home}/Movies/a.mov"));
            let text = fs::read_to_string(d.join(LOG_NAME)).unwrap();
            assert!(text.contains("열기 ~/Movies/a.mov"), "{text}");
            assert!(!text.contains(&home));
        }
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn ffmpeg_failed_reports_signal_and_code() {
        use std::os::unix::process::ExitStatusExt;
        // init 전에는 DIR이 없어 아무것도 쓰지 않고 panic도 하지 않는다
        ffmpeg_failed("t", &std::process::ExitStatus::from_raw(9), &[], "tail");
        ffmpeg_failed("t", &std::process::ExitStatus::from_raw(1 << 8), &[], "");
    }

    #[test]
    fn signal_names() {
        assert_eq!(signal_name(libc::SIGABRT), "SIGABRT(6)");
        assert_eq!(signal_name(99), "시그널 99");
    }
}
