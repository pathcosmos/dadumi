//! 안정성 진단: 로그 파일, panic 기록, 실행 마커 (docs/stability-plan.md 1단계)
//!
//! - 로그: `~/Library/Logs/com.pathcosmos.dadumi/dadumi.log`, 1MB가 넘으면 `dadumi.1.log`…로 넘기고 5개만 둔다.
//! - panic: 훅에서 스레드·위치·메시지·백트레이스를 로그에 남긴다 (이후 원래 훅도 그대로 실행).
//! - 실행 마커: 시작할 때 `running.lock`을 만들고 정상 종료 때 지운다. 시작했을 때 남아 있으면 지난 실행이 비정상 종료.
//! - 쓰기 실패는 모두 조용히 넘어간다. 기록하려다 앱이 죽으면 안 된다.
//! - 홈 폴더 경로는 `~`로 바꿔 쓴다 (내보낸 로그에서 사용자 이름이 드러나지 않게).

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

const MAX_BYTES: u64 = 1_000_000;
/// 현재 로그 + 지난 로그 합쳐 이 개수만 둔다
const KEEP: usize = 5;
const LOG_NAME: &str = "dadumi.log";
const MARKER: &str = "running.lock";
/// 화면에서 보낸 한 줄의 최대 길이
const MAX_EVENT_CHARS: usize = 8000;

static DIR: OnceLock<PathBuf> = OnceLock::new();
static PREV_CRASH: OnceLock<Option<String>> = OnceLock::new();
static WRITE: Mutex<()> = Mutex::new(());

/// 기본 로그 폴더 (tauri의 app_log_dir과 같은 곳)
pub fn default_dir() -> Option<PathBuf> {
    std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Library/Logs/com.pathcosmos.dadumi"))
}

/// 지난 실행이 비정상 종료였으면 그때의 마커 내용 (2단계 안내 화면용)
#[allow(dead_code)]
pub fn previous_crash() -> Option<&'static str> {
    PREV_CRASH.get().and_then(|o| o.as_deref())
}

/// 시작할 때 한 번: 마커 확인·갱신, panic 훅, 종료 처리 등록
pub fn init(dir: PathBuf) {
    let _ = fs::create_dir_all(&dir);
    if DIR.set(dir.clone()).is_err() {
        return;
    }
    let prev = check_marker(&dir, std::process::id(), pid_alive);
    let _ = PREV_CRASH.set(prev.clone());
    write_marker(&dir);
    install_panic_hook();
    unsafe {
        libc::atexit(at_exit);
    }
    log("INFO", &format!("시작 v{} pid={}", env!("CARGO_PKG_VERSION"), std::process::id()));
    if let Some(p) = prev {
        log("WARN", &format!("지난 실행이 정상 종료되지 않았음 (마커: {})", p.replace('\n', " ")));
    }
}

/// 정상 종료 표시 (RunEvent::Exit, atexit에서 부른다)
pub fn clean_exit() {
    let Some(dir) = DIR.get() else { return };
    let marker = dir.join(MARKER);
    // 다른(새로 뜬) 실행이 덮어쓴 마커는 건드리지 않는다
    if marker_pid(&marker) == Some(std::process::id()) {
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

fn marker_pid(path: &Path) -> Option<u32> {
    fs::read_to_string(path).ok()?.lines().next()?.trim().parse().ok()
}

/// 마커가 남아 있고 그 프로세스가 지금 없으면 비정상 종료. 내용을 돌려준다.
fn check_marker(dir: &Path, own_pid: u32, alive: impl Fn(u32) -> bool) -> Option<String> {
    let path = dir.join(MARKER);
    let text = fs::read_to_string(&path).ok()?;
    let pid: u32 = text.lines().next()?.trim().parse().ok()?;
    if pid == own_pid || alive(pid) {
        // 같은 프로세스이거나 다른 Dadumi가 아직 실행 중 (업데이트 후 재시작 때 옛 프로세스가 잠깐 남는 경우 포함)
        return None;
    }
    Some(text.trim().to_string())
}

fn write_marker(dir: &Path) {
    let now = unix_secs();
    let text = format!("{}\n{}\nv{}\n", std::process::id(), iso(now), env!("CARGO_PKG_VERSION"));
    let _ = fs::write(dir.join(MARKER), text);
}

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
    log(&format!("{level}").as_str(), &format!("[화면] {msg}"));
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
        fs::write(d.join(MARKER), "4242\n2026-12-01T00:00:00Z\nv0.1.5\n").unwrap();
        let crashed = check_marker(&d, 10, |_| false);
        assert!(crashed.is_some_and(|s| s.starts_with("4242")), "죽은 프로세스의 마커는 비정상 종료");
        assert_eq!(check_marker(&d, 10, |_| true), None, "아직 실행 중인 다른 앱");
        assert_eq!(check_marker(&d, 4242, |_| false), None, "내 마커");
        fs::write(d.join(MARKER), "쓰레기").unwrap();
        assert_eq!(check_marker(&d, 10, |_| false), None, "깨진 마커는 무시");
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
}
