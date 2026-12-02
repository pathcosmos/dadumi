use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader};
use std::sync::{Arc, Mutex};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager, State};

mod diag;
mod i18n;
mod proxy;
#[cfg(test)]
mod fault_tests;
use i18n::tr;
mod mcp;

/// `dadumi --mcp`: AI 에이전트용 MCP 서버(stdio). 앱 창은 띄우지 않고, 켜져 있는 앱에 명령을 넘긴다
pub fn mcp_bridge() -> i32 {
    mcp::bridge()
}

fn bundled(name: &str) -> Option<std::path::PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|e| e.parent().map(|d| d.join("../Resources/bin").join(name)))
        .and_then(|p| p.canonicalize().ok())
}

/// ffmpeg/ffprobe 위치: ① 앱에 번들된 것(Contents/Resources/bin) ② Homebrew/시스템 설치 순
fn bin(name: &str) -> String {
    if let Some(p) = bundled(name) {
        return p.to_string_lossy().into_owned();
    }
    for dir in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"] {
        let p = format!("{dir}/{name}");
        if std::path::Path::new(&p).exists() {
            return p;
        }
    }
    name.to_string()
}

/// 잠금이 "독"이 돼도(다른 스레드가 쥔 채 panic) 안의 값을 그대로 쓴다.
/// `lock().unwrap()`이면 한 번의 panic이 종료 처리·창 닫기 처리까지 연쇄로 panic시킨다 (docs/stability-plan.md 3단계).
pub(crate) trait LockExt<T> {
    fn lock_safe(&self) -> std::sync::MutexGuard<'_, T>;
}

impl<T> LockExt<T> for Mutex<T> {
    fn lock_safe(&self) -> std::sync::MutexGuard<'_, T> {
        self.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

/// 글의 끝에서 최대 max바이트 (문자를 쪼개지 않는다). `&s[len-max..]`는 한글 같은 여러 바이트 글자의 가운데를 자르면 panic한다
pub(crate) fn tail_str(s: &str, max: usize) -> &str {
    if s.len() <= max {
        return s;
    }
    let mut start = s.len() - max;
    while !s.is_char_boundary(start) {
        start += 1;
    }
    &s[start..]
}

/// 줄 단위로 읽는다. 유효하지 않은 UTF-8은 깨진 글자(U+FFFD)로 바꿔 계속 읽는다.
/// `lines().map_while(Result::ok)`는 그런 줄에서 읽기를 멈춰, 파이프가 차면 ffmpeg가 멈춘다.
pub(crate) fn lines_lossy<R: BufRead>(mut r: R) -> impl Iterator<Item = String> {
    let mut buf = Vec::new();
    std::iter::from_fn(move || {
        buf.clear();
        match r.read_until(b'\n', &mut buf) {
            Ok(0) | Err(_) => None,
            Ok(_) => {
                while matches!(buf.last(), Some(b'\n' | b'\r')) {
                    buf.pop();
                }
                Some(String::from_utf8_lossy(&buf).into_owned())
            }
        }
    })
}

/// ffprobe/ffmpeg 오류 원문에서 사람이 볼 한 줄만 남긴다: 마지막 줄, 파일 경로·`[mov,mp4 @ 0x…]` 같은 내부 표시 제거
pub(crate) fn error_detail(raw: &str, path: &str) -> String {
    let line = raw.lines().rev().map(str::trim).find(|l| !l.is_empty()).unwrap_or("");
    let mut line = line.replace(path, "").trim_start_matches(':').trim().to_string();
    if line.starts_with('[') {
        if let Some(i) = line.find("] ") {
            line = line[i + 2..].trim().to_string();
        }
    }
    let line = line.trim_start_matches(':').trim();
    tail_str(line, 200).trim().to_string()
}

/// 영상·음악 파일을 읽지 못했을 때 화면에 보일 문장
pub(crate) fn unreadable_media(raw: &str, path: &str) -> String {
    tr("error.mediaUnreadable", &[("detail", &error_detail(raw, path))])
}

/// ffmpeg가 정상(0)으로 끝나지 않았을 때 화면에 보일 글: stderr 끝부분이 있으면 그것, 없으면(시그널로 죽는 등) 종료 방식
pub(crate) fn failure_text(status: Option<&std::process::ExitStatus>, tail: &str) -> String {
    use std::os::unix::process::ExitStatusExt;
    if !tail.trim().is_empty() {
        return tail.to_string();
    }
    let how = match status {
        Some(st) => match (st.code(), st.signal()) {
            (Some(c), _) => format!("exit {c}"),
            (None, Some(s)) => format!("signal {s}"),
            _ => "unknown".to_string(),
        },
        None => "unknown".to_string(),
    };
    tr("error.ffmpegExit", &[("how", &how)])
}

/// ffmpeg 실행 명령
fn ffmpeg_cmd() -> Command {
    Command::new(bin("ffmpeg"))
}

/// 앱이 비정상 종료(강제 종료, 크래시)되면 ffmpeg가 고아로 남아 계속 돈다(ffmpeg는 SIGPIPE를 무시함).
/// 그래서 작업마다 작은 감시 프로세스를 붙여, 앱 프로세스가 사라지면 ffmpeg를 종료하고 임시 출력(.part)을 지운다.
/// ffmpeg가 먼저 끝나면 감시 프로세스도 곧 끝난다.
/// parts: 이 ffmpeg가 쓰는 임시 출력들 (나눠 인코딩은 ffmpeg 하나가 조각 여러 개를 쓴다)
fn spawn_reaper(app_pid: u32, child_pid: u32, parts: &[&str]) {
    let script = r#"a="$1"; c="$2"; shift 2
while kill -0 "$a" 2>/dev/null && kill -0 "$c" 2>/dev/null; do sleep 1; done
if ! kill -0 "$a" 2>/dev/null; then kill -9 "$c" 2>/dev/null; for f in "$@"; do rm -f "$f" "$(dirname "$f")/._$(basename "$f")"; done; fi"#;
    let mut args = vec!["-c".to_string(), script.to_string(), "dadumi-reaper".to_string(), app_pid.to_string(), child_pid.to_string()];
    args.extend(parts.iter().map(|p| p.to_string()));
    let _ = Command::new("/bin/sh")
        .args(&args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

#[derive(Serialize)]
struct ToolInfo {
    path: String,
    bundled: bool,
}

/// 사용 중인 ffmpeg 위치 (번들인지 시스템 설치인지 화면에 표시용)
#[tauri::command]
fn tool_info() -> ToolInfo {
    ToolInfo { path: bin("ffmpeg"), bundled: bundled("ffmpeg").is_some() }
}

#[derive(Serialize)]
struct MediaInfo {
    duration: f64,
    width: Option<u32>,
    height: Option<u32>,
    has_audio: bool,
    fps: Option<f64>,
    /// r_frame_rate 원문 (예: "60000/1001") — 출력 fps를 원본과 정확히 맞추는 데 사용
    fps_expr: Option<String>,
    /// 색 범위: "tv"(리미티드) / "pc"(풀레인지, yuvj 포함). 모르면 None — 출력 규격과 같은 원본은 scale/pad를 건너뛰는 데 사용
    color_range: Option<String>,
    /// 화소 비율 (예: "1:1"). 없으면 None
    sar: Option<String>,
    /// 표시 회전(도, 예: -90). ffmpeg는 이만큼 돌려서 디코딩한다
    rotation: Option<f64>,
}

/// ffprobe 영상 스트림의 색 범위: color_range가 없으면 yuvj 화소 형식은 풀레인지로 본다
fn color_range_of(s: &serde_json::Value) -> Option<String> {
    match s["color_range"].as_str() {
        Some(r @ ("tv" | "pc")) => Some(r.to_string()),
        _ if s["pix_fmt"].as_str().is_some_and(|p| p.starts_with("yuvj")) => Some("pc".into()),
        _ => None,
    }
}

#[tauri::command]
fn probe(path: String) -> Result<MediaInfo, String> {
    let out = Command::new(bin("ffprobe"))
        .args(["-v", "error", "-show_streams", "-show_format", "-of", "json", &path])
        .output()
        .map_err(|e| format!("{}: {e}", tr("error.ffmpegUnrunnable", &[])))?;
    if !out.status.success() {
        return Err(unreadable_media(&String::from_utf8_lossy(&out.stderr), &path));
    }
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).map_err(|e| unreadable_media(&e.to_string(), &path))?;
    let streams = v["streams"].as_array().cloned().unwrap_or_default();
    // 영상도 소리도 없는 파일(깨진 컨테이너가 헤더만 읽힌 경우)은 쓸 수 없다
    if !streams.iter().any(|s| s["codec_type"] == "video" || s["codec_type"] == "audio") {
        return Err(unreadable_media("no video or audio stream", &path));
    }
    let video = streams.iter().find(|s| s["codec_type"] == "video");
    Ok(MediaInfo {
        duration: v["format"]["duration"].as_str().and_then(|d| d.parse().ok()).unwrap_or(0.0),
        width: video.and_then(|s| s["width"].as_u64()).map(|x| x as u32),
        height: video.and_then(|s| s["height"].as_u64()).map(|x| x as u32),
        has_audio: streams.iter().any(|s| s["codec_type"] == "audio"),
        fps_expr: video
            .and_then(|s| s["r_frame_rate"].as_str())
            .filter(|r| r.split_once('/').is_some_and(|(n, d)| n.parse::<u64>().is_ok() && d.parse::<u64>().is_ok_and(|d| d > 0)))
            .map(String::from),
        fps: video.and_then(|s| s["r_frame_rate"].as_str()).and_then(|r| {
            let (n, d) = r.split_once('/')?;
            let (n, d): (f64, f64) = (n.parse().ok()?, d.parse().ok()?);
            if d > 0.0 { Some(n / d) } else { None }
        }),
        color_range: video.and_then(color_range_of),
        sar: video.and_then(|s| s["sample_aspect_ratio"].as_str()).map(String::from),
        rotation: video.and_then(|s| {
            let side = s["side_data_list"].as_array().and_then(|l| l.iter().find_map(|d| d["rotation"].as_f64()));
            side.or_else(|| s["tags"]["rotate"].as_str()?.parse().ok())
        }),
    })
}

#[derive(Serialize, Clone)]
struct Progress {
    job_id: String,
    /// 0.0 ~ 1.0
    ratio: f64,
    done: bool,
    ok: bool,
    /// 실패 시 ffmpeg stderr 마지막 줄들
    error: Option<String>,
}

/// 실행 중인 작업의 pid (취소용)
#[derive(Default)]
struct Running(Mutex<HashMap<String, u32>>);

/// 인코딩 중인 작업의 임시 출력(.part) 경로 — 앱 종료 시 정리용
#[derive(Default)]
struct Parts(Mutex<HashMap<String, String>>);

/// 사용자가 "그래도 종료"를 선택했는지
#[derive(Default)]
struct AllowExit(std::sync::atomic::AtomicBool);

/// 화면의 큐에 실행 중인 작업이 있는지 (분석 단계의 ffmpeg 실행 사이 틈까지 포함하기 위해 화면이 알려 준다)
#[derive(Default)]
struct QueueBusy(std::sync::atomic::AtomicBool);

#[tauri::command]
fn set_busy(state: State<'_, QueueBusy>, awake: State<'_, KeepAwake>, busy: bool) {
    state.0.store(busy, std::sync::atomic::Ordering::SeqCst);
    awake.set(busy);
}

/// 인코딩하는 동안 macOS에 "사용자가 시킨 작업 중"이라고 알린다: App Nap으로 앱이 느려지지 않고, 자리를 비워도 Mac이 잠들지 않는다
/// (화면은 꺼질 수 있다). 화면의 큐 코드가 멈추지 않게 하는 것은 tauri.conf.json의 backgroundThrottling: disabled.
#[derive(Default)]
struct KeepAwake(Mutex<Option<awake::Token>>);

impl KeepAwake {
    fn set(&self, on: bool) {
        let mut t = self.0.lock_safe();
        if on && t.is_none() {
            *t = Some(awake::begin());
        } else if !on {
            if let Some(tok) = t.take() {
                awake::end(tok);
            }
        }
    }
    #[cfg(test)]
    fn active(&self) -> bool {
        self.0.lock_safe().is_some()
    }
}

#[cfg(target_os = "macos")]
mod awake {
    use objc2::rc::Retained;
    use objc2::runtime::{NSObjectProtocol, ProtocolObject};
    use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};

    pub struct Token(Retained<ProtocolObject<dyn NSObjectProtocol>>);
    // NSProcessInfo의 activity 객체는 어느 스레드에서 끝내도 된다
    unsafe impl Send for Token {}

    pub fn begin() -> Token {
        // pmset -g assertions에 보이는 이름 (한글은 빈 이름으로 보여 영어로)
        let reason = NSString::from_str("Dadumi: encoding video");
        Token(NSProcessInfo::processInfo().beginActivityWithOptions_reason(NSActivityOptions::UserInitiated, &reason))
    }

    pub fn end(t: Token) {
        unsafe { NSProcessInfo::processInfo().endActivity(&t.0) }
    }
}

#[cfg(not(target_os = "macos"))]
mod awake {
    pub struct Token;
    pub fn begin() -> Token {
        Token
    }
    pub fn end(_: Token) {}
}

/// .part 경로가 맞는지 확인하고 최종 경로를 돌려준다 (임의 파일 삭제/이동 방지)
fn final_of_part(part: &str) -> Option<String> {
    part.strip_suffix(".part").filter(|f| !f.is_empty()).map(String::from)
}

/// NAS(SMB) 등 확장 속성을 못 담는 디스크에서 macOS가 만드는 짝 파일(`._이름.part`)을 지운다.
/// 이름을 바꿀 때 함께 옮겨지지 않고 남는 경우가 있어 .part를 정리할 때마다 같이 지운다. `.part`의 짝만 다룬다.
fn remove_part_sidecar(part: &str) {
    let p = std::path::Path::new(part);
    if let (Some(dir), Some(name)) = (p.parent(), p.file_name().and_then(|n| n.to_str())) {
        if name.ends_with(".part") {
            let _ = std::fs::remove_file(dir.join(format!("._{name}")));
        }
    }
}

/// 앱이 비정상 종료돼 남은 임시 출력(.part)을 지운다
#[tauri::command]
fn remove_part(path: String) -> Result<(), String> {
    if final_of_part(&path).is_none() {
        return Err(tr("error.notPartFile", &[]));
    }
    let p = std::path::Path::new(&path);
    if p.is_file() {
        std::fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    remove_part_sidecar(&path);
    Ok(())
}

/// 실행 중인 ffmpeg를 모두 즉시 종료하고 임시 출력(.part)을 지운다 (앱 종료 시)
fn kill_all_and_cleanup(app: &AppHandle) {
    app.state::<proxy::ProxyJob>().kill();
    let pids: Vec<u32> = app.state::<Running>().0.lock_safe().values().copied().collect();
    for pid in pids {
        unsafe {
            libc::kill(pid as i32, libc::SIGKILL);
        }
    }
    let parts: Vec<String> = app.state::<Parts>().0.lock_safe().values().cloned().collect();
    for p in parts {
        let _ = std::fs::remove_file(&p);
        remove_part_sidecar(&p);
    }
}

/// 사용자가 종료 확인 창에서 "종료"를 고른 뒤 호출
#[tauri::command]
fn quit_now(app: AppHandle) {
    app.state::<AllowExit>().0.store(true, std::sync::atomic::Ordering::SeqCst);
    kill_all_and_cleanup(&app);
    app.exit(0);
}

fn has_running(app: &AppHandle) -> bool {
    app.state::<QueueBusy>().0.load(std::sync::atomic::Ordering::SeqCst)
        || !app.state::<Running>().0.lock_safe().is_empty()
        || !app.state::<Parts>().0.lock_safe().is_empty()
}

/// 임시 작업 폴더 (샘플 인코딩, 2-pass 로그). 이 폴더 밖의 파일은 삭제/조회하지 않는다.
fn work_dir() -> std::path::PathBuf {
    let d = std::env::temp_dir().join("dadumi");
    let _ = std::fs::create_dir_all(&d);
    d
}

#[tauri::command]
fn temp_dir() -> String {
    work_dir().to_string_lossy().into_owned()
}

fn in_work_dir(path: &str) -> Result<std::path::PathBuf, String> {
    let p = std::path::PathBuf::from(path);
    if p.starts_with(work_dir()) && !p.components().any(|c| c.as_os_str() == "..") {
        Ok(p)
    } else {
        Err(tr("error.outsideTemp", &[]))
    }
}

#[tauri::command]
fn file_size(path: String) -> Result<u64, String> {
    std::fs::metadata(in_work_dir(&path)?).map(|m| m.len()).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_temp_file(path: String) -> Result<(), String> {
    let p = in_work_dir(&path)?;
    if p.exists() {
        std::fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[derive(Serialize)]
struct RunResult {
    ok: bool,
    /// stderr 끝부분 (VMAF 점수, 오류 메시지 확인용)
    output: String,
}

/// ffmpeg를 한 번 실행하고 끝날 때까지 기다린다 (화질 분석용). 취소 시 `cancel_render`가 같은 job_id로 종료시킨다.
#[tauri::command]
async fn run_ffmpeg(running: State<'_, Running>, job_id: String, args: Vec<String>) -> Result<RunResult, String> {
    let mut child = ffmpeg_cmd()
        .args(&args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    running.0.lock_safe().insert(job_id.clone(), child.id());
    spawn_reaper(std::process::id(), child.id(), &[]);
    let stderr = child.stderr.take().ok_or("no stderr")?;
    let res = tauri::async_runtime::spawn_blocking(move || {
        let mut text = String::new();
        for line in lines_lossy(BufReader::new(stderr)) {
            text.push_str(&line);
            text.push('\n');
            if text.len() > 8000 {
                text = tail_str(&text, 4000).to_string();
            }
        }
        let wait = child.wait();
        let ok = wait.as_ref().map(|s| s.success()).unwrap_or(false);
        if let Ok(st) = &wait {
            if !st.success() {
                diag::ffmpeg_failed("run_ffmpeg", st, &args, &text);
            }
        }
        (ok, text)
    })
    .await
    .map_err(|e| e.to_string());
    running.0.lock_safe().remove(&job_id);
    let (ok, mut output) = res?;
    if output.len() > 4000 {
        output = tail_str(&output, 4000).to_string();
    }
    Ok(RunResult { ok, output })
}

/// 색인 자리를 미리 잡는 인자(-moov_size N)를 예전 방식(-movflags +faststart)으로 바꾼 인자. 해당 인자가 없으면 None
fn faststart_fallback(args: &[String]) -> Option<Vec<String>> {
    let i = args.iter().position(|a| a == "-moov_size")?;
    if i + 1 >= args.len() {
        return None;
    }
    let mut out = args.to_vec();
    out.splice(i..i + 2, ["-movflags".to_string(), "+faststart".to_string()]);
    Some(out)
}

/// 동시 인코딩 단계: 타임라인을 나눈 구간들을 각각 임시 파일로 동시에 인코딩한다 (하드웨어 인코더가 여러 개인 Mac).
/// 보통 ffmpeg 하나(runs 1개)가 조각(temps) 여러 개를 쓴다. 끝나면 `list_file`(concat 목록)을 써 두고,
/// 이어지는 패스가 그 목록으로 이어 붙인다.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ParallelStage {
    runs: Vec<Vec<String>>,
    /// 실행별 영상 길이(초, 실행이 쓰는 조각 중 가장 긴 것) — 진행률 계산용
    durations: Vec<f64>,
    /// 구간별 임시 출력 (작업 폴더 안)
    temps: Vec<String>,
    list_file: String,
    list: String,
}

/// ffmpeg 여러 개를 동시에 돌리며 `-progress` 출력(out_time_us)을 읽는다. 하나라도 실패하면 나머지를 멈춘다.
/// parts[i]: i번째 실행이 쓰는 임시 출력들 (앱이 꺼지면 지운다). on_progress(i, 초)는 각 실행의 진행 시각, 결과는 실패 시 stderr 끝부분.
fn run_many(app: &AppHandle, key: &str, runs: &[Vec<String>], parts: Option<&[Vec<String>]>, on_progress: Arc<dyn Fn(usize, f64) + Send + Sync>) -> Result<(), String> {
    let mut children = Vec::new();
    let mut readers = Vec::new();
    let tails: Vec<Arc<Mutex<VecDeque<String>>>> = runs.iter().map(|_| Arc::new(Mutex::new(VecDeque::new()))).collect();
    let kill_all = |children: &Vec<std::process::Child>| {
        for c in children {
            unsafe {
                libc::kill(c.id() as i32, libc::SIGTERM);
            }
        }
    };
    for (i, args) in runs.iter().enumerate() {
        let mut child = match ffmpeg_cmd().args(args).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() {
            Ok(c) => c,
            Err(e) => {
                kill_all(&children);
                return Err(e.to_string());
            }
        };
        let k = format!("{key}#{i}");
        app.state::<Running>().0.lock_safe().insert(k.clone(), child.id());
        let mine: Vec<&str> = parts.map(|p| p[i].iter().map(String::as_str).collect()).unwrap_or_default();
        for (j, f) in mine.iter().enumerate() {
            app.state::<Parts>().0.lock_safe().insert(format!("{k}/{j}"), f.to_string());
        }
        spawn_reaper(std::process::id(), child.id(), &mine);
        let stdout = child.stdout.take().unwrap();
        let stderr = child.stderr.take().unwrap();
        let tail = tails[i].clone();
        readers.push(std::thread::spawn(move || {
            for line in lines_lossy(BufReader::new(stderr)) {
                let mut t = tail.lock_safe();
                if t.len() >= 20 {
                    t.pop_front();
                }
                t.push_back(line);
            }
        }));
        let cb = on_progress.clone();
        readers.push(std::thread::spawn(move || {
            for line in lines_lossy(BufReader::new(stdout)) {
                if let Some(us) = line.strip_prefix("out_time_us=").and_then(|x| x.trim().parse::<f64>().ok()) {
                    cb(i, us / 1e6);
                }
            }
        }));
        children.push(child);
    }
    // 끝날 때까지 기다리며, 하나라도 실패(또는 취소)하면 나머지를 멈춘다
    let pids: Vec<u32> = children.iter().map(|c| c.id()).collect();
    let mut status: Vec<Option<bool>> = vec![None; children.len()];
    let mut failed: Option<usize> = None;
    let mut failed_status: Option<std::process::ExitStatus> = None;
    while status.iter().any(|s| s.is_none()) {
        for (i, c) in children.iter_mut().enumerate() {
            if status[i].is_none() {
                if let Ok(Some(st)) = c.try_wait() {
                    status[i] = Some(st.success());
                    if !st.success() && failed.is_none() {
                        failed = Some(i);
                        failed_status = Some(st);
                        let tail = tails[i].lock_safe().iter().cloned().collect::<Vec<_>>().join("\n");
                        diag::ffmpeg_failed(&format!("run_many {key}#{i}"), &st, &runs[i], &tail);
                        for p in &pids {
                            unsafe {
                                libc::kill(*p as i32, libc::SIGTERM);
                            }
                        }
                    }
                }
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
    for r in readers {
        let _ = r.join();
    }
    for i in 0..runs.len() {
        let k = format!("{key}#{i}");
        app.state::<Running>().0.lock_safe().remove(&k);
        app.state::<Parts>().0.lock_safe().retain(|name, _| !name.starts_with(&format!("{k}/")));
    }
    match failed {
        Some(i) => Err(failure_text(failed_status.as_ref(), &tails[i].lock_safe().iter().cloned().collect::<Vec<_>>().join("\n"))),
        None => Ok(()),
    }
}

fn run_parallel(app: &AppHandle, job_id: &str, ps: &ParallelStage, weight: f64) -> Result<(), String> {
    std::fs::write(&ps.list_file, &ps.list).map_err(|e| e.to_string())?;
    let total: f64 = ps.durations.iter().sum::<f64>().max(1e-6);
    let done = Arc::new(Mutex::new(vec![0.0f64; ps.runs.len()]));
    let durations = ps.durations.clone();
    let (app2, id) = (app.clone(), job_id.to_string());
    let cb: Arc<dyn Fn(usize, f64) + Send + Sync> = Arc::new(move |i, t| {
        let mut d = done.lock_safe();
        d[i] = t.min(durations[i]);
        let r = d.iter().sum::<f64>() / total;
        let _ = app2.emit("render-progress", Progress { job_id: id.clone(), ratio: weight * r.clamp(0.0, 1.0), done: false, ok: true, error: None });
    });
    run_many(app, job_id, &ps.runs, Some(&stage_parts(ps)?), cb)
}

/// 동시 인코딩 단계의 모양이 맞는지: 실행은 ffmpeg 하나(조각 여러 개를 씀) 또는 조각마다 하나, 진행률용 길이는 실행마다
fn stage_ok(ps: &ParallelStage) -> bool {
    !ps.runs.is_empty() && !ps.temps.is_empty() && ps.runs.len() == ps.durations.len() && stage_parts(ps).is_ok()
}

/// 실행마다 쓰는 임시 조각: 실행이 조각마다 하나면 하나씩, 실행이 하나면(조각을 ffmpeg 하나로 인코딩) 모두
fn stage_parts(ps: &ParallelStage) -> Result<Vec<Vec<String>>, String> {
    if ps.runs.len() == ps.temps.len() {
        Ok(ps.temps.iter().map(|t| vec![t.clone()]).collect())
    } else if ps.runs.len() == 1 {
        Ok(vec![ps.temps.clone()])
    } else {
        Err(tr("error.parallelMismatch", &[]))
    }
}

#[derive(Clone, Serialize)]
struct SpeedTick {
    run: usize,
    t: f64,
}

/// 속도 측정: ffmpeg 여러 개를 동시에 짧게 돌려, 시작 직후(warmup초)를 뺀 구간의 처리 속도(영상 초/실제 초)를 더해 돌려준다.
/// 각 실행 인자에는 `-progress pipe:1 -stats_period 0.25`가 들어 있어야 한다.
#[tauri::command]
async fn measure_speed(app: AppHandle, runs: Vec<Vec<String>>, warmup: f64) -> Result<f64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let start = std::time::Instant::now();
        let samples: Arc<Mutex<Vec<Vec<(f64, f64)>>>> = Arc::new(Mutex::new(vec![Vec::new(); runs.len()]));
        let s2 = samples.clone();
        let app2 = app.clone();
        let cb: Arc<dyn Fn(usize, f64) + Send + Sync> = Arc::new(move |i, t| {
            if let Some(series) = s2.lock_safe().get_mut(i) {
                series.push((start.elapsed().as_secs_f64(), t));
            }
            // 큐에 넣는 중 진행 표시용: 몇 번째 실행이 영상 몇 초까지 처리했는지
            let _ = app2.emit("speed-progress", SpeedTick { run: i, t });
        });
        run_many(&app, "speed-probe", &runs, None, cb)?;
        let all = samples.lock_safe();
        overlap_rate(&all, warmup).ok_or_else(|| tr("error.speedUnmeasurable", &[]))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// 동시에 돈 여러 실행의 합계 처리 속도: 모두가 함께 돌던 구간(warmup ~ 가장 먼저 끝난 실행의 마지막 기록)에서
/// 각 실행이 처리한 영상 길이를 더해 그 시간으로 나눈다. (실행마다 속도를 따로 재서 더하면, 하나가 먼저 끝난 뒤
/// 혼자 빨라진 구간까지 더해져 동시 처리 속도를 부풀린다.)
fn overlap_rate(series: &[Vec<(f64, f64)>], warmup: f64) -> Option<f64> {
    if series.len() == 1 {
        return steady_rate(&series[0], warmup);
    }
    let end = series.iter().map(|v| v.last().map(|x| x.0)).collect::<Option<Vec<_>>>()?.into_iter().fold(f64::INFINITY, f64::min);
    let at = |v: &[(f64, f64)], t: f64| v.iter().take_while(|x| x.0 <= t).last().map(|x| x.1).unwrap_or(0.0);
    let start = if end - warmup >= 0.5 { warmup } else { 0.0 };
    let dt = end - start;
    if dt <= 0.0 {
        return None;
    }
    let done: f64 = series.iter().map(|v| at(v, end) - at(v, start)).sum();
    (done > 0.0).then(|| done / dt)
}

/// (경과 초, 처리한 영상 초) 기록에서 warmup 이후의 처리 속도. 기록이 짧으면 처음부터 계산
fn steady_rate(v: &[(f64, f64)], warmup: f64) -> Option<f64> {
    let last = *v.last()?;
    let first = v.iter().find(|(t, o)| *t >= warmup && *o > 0.0).copied().filter(|f| last.0 - f.0 >= 0.5).unwrap_or((0.0, 0.0));
    let dt = last.0 - first.0;
    (dt > 0.0 && last.1 > first.1).then(|| (last.1 - first.1) / dt)
}

/// 작업 폴더 안에 텍스트 파일을 쓴다 (concat 목록 등)
#[tauri::command]
fn write_temp_text(path: String, content: String) -> Result<(), String> {
    std::fs::write(in_work_dir(&path)?, content).map_err(|e| e.to_string())
}

/// 파일을 디스크(또는 NAS)까지 내린다. macOS의 `sync_all`(F_FULLFSYNC)은 SMB 같은 네트워크 볼륨에서
/// "Operation not supported"로 실패하므로 그때는 보통의 fsync로 내린다 (문서 13절)
fn flush_to_disk(f: &std::fs::File) -> std::io::Result<()> {
    match f.sync_all() {
        Err(e) if matches!(e.raw_os_error(), Some(libc::ENOTSUP) | Some(libc::EINVAL) | Some(libc::ENOTTY)) => {
            use std::os::fd::AsRawFd;
            if unsafe { libc::fsync(f.as_raw_fd()) } == 0 {
                Ok(())
            } else {
                Err(std::io::Error::last_os_error())
            }
        }
        r => r,
    }
}

/// 폴더 쓰기 속도(MB/s): 64MB를 써서 디스크까지 내린 시간을 잰다 (NAS·외장 드라이브 판단용).
/// 시험 파일은 출력 폴더 안의 숨김 하위 폴더에 쓰고, 끝나면 그 폴더를 통째로 지운다 (성공·실패와 상관없이).
fn measure_write(dir: &std::path::Path) -> Result<f64, String> {
    use std::io::Write;
    if !dir.is_dir() {
        return Err(tr("error.noFolder", &[]));
    }
    let name = format!(".dadumi-speedtest-{}", std::process::id());
    let sub = dir.join(&name);
    if let Err(e) = std::fs::create_dir(&sub) {
        if e.kind() != std::io::ErrorKind::AlreadyExists {
            return Err(e.to_string());
        }
    }
    let p = sub.join("t");
    let buf = vec![0x5au8; 4 << 20];
    let t = std::time::Instant::now();
    let res = (|| -> std::io::Result<()> {
        let mut f = std::fs::File::create(&p)?;
        for _ in 0..16 {
            f.write_all(&buf)?;
        }
        flush_to_disk(&f)
    })();
    let secs = t.elapsed().as_secs_f64();
    let _ = std::fs::remove_file(&p);
    clean_test_dir_soon(dir, &name);
    res.map_err(|e| e.to_string())?;
    Ok(64.0 / secs.max(1e-3))
}

/// dir 안의 시험 폴더 name과 그 짝 파일(`._name`)을 지운다. SMB가 아직 놓지 않았으면 잠시 뒤에 다시 지운다 (앱을 기다리게 하지 않음).
fn clean_test_dir_soon(dir: &std::path::Path, name: &str) {
    let sub = dir.join(name);
    let sidecar = dir.join(format!("._{name}"));
    if !clean_test_dir(&sub, &sidecar, 15) {
        std::thread::spawn(move || {
            if !clean_test_dir(&sub, &sidecar, 24 * 5) {
                eprintln!("시험 폴더를 지우지 못함 {}", sub.display());
            }
        });
    }
}

/// 쓰기 시험 폴더를 지운다. 안의 것은 모두 이 시험이 만든 것이다: 시험 파일, SMB가 확장 속성을 담는 짝 파일(`._t`),
/// 열린 채 지워진 파일을 SMB가 바꿔 둔 `.smbdelete…`와 그 짝 파일 (13절: 출력 폴더에 `._.smbdelete…`가 남은 적이 있다).
/// 지워질 때까지 200ms 간격으로 tries번 다시 시도한다. 폴더 자체의 짝 파일(`._.dadumi-speedtest-…`)도 지운다.
fn clean_test_dir(sub: &std::path::Path, sidecar: &std::path::Path, tries: u32) -> bool {
    for i in 0..tries {
        if let Ok(rd) = std::fs::read_dir(sub) {
            for e in rd.flatten() {
                let _ = std::fs::remove_file(e.path());
            }
        }
        if std::fs::remove_dir(sub).is_ok() || !sub.exists() {
            let _ = std::fs::remove_file(sidecar);
            return true;
        }
        if i + 1 < tries {
            std::thread::sleep(std::time::Duration::from_millis(200));
        }
    }
    false
}

#[tauri::command]
async fn write_speed(dir: String) -> Result<f64, String> {
    tauri::async_runtime::spawn_blocking(move || measure_write(std::path::Path::new(&dir)))
        .await
        .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
struct ReadSpeed {
    /// 동시에 읽은 전체 속도 (MB/s)
    mbps: f64,
    /// 파일 크기 (바이트)
    size: u64,
}

/// 원본 파일 읽기 속도: 서로 떨어진 `streams`곳에서 동시에 32MB씩, 캐시를 쓰지 않고 1MB 단위로 읽는다.
/// 느린 카드·네트워크 원본에서 나눠 인코딩할 때 읽기가 따라오는지 판단하는 데 쓴다 (1초 안팎).
#[tauri::command]
async fn read_speed(path: String, streams: u32) -> Result<ReadSpeed, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::{Read, Seek, SeekFrom};
        use std::os::fd::AsRawFd;
        const CHUNK: u64 = 32 << 20;
        let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
        let n = streams.clamp(1, 4) as u64;
        if size < CHUNK * (n + 1) {
            return Ok(ReadSpeed { mbps: f64::INFINITY, size });
        }
        // 실행마다 다른 자리 (같은 자리를 다시 읽지 않게)
        let jitter = (std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0) as u64) % (size / (2 * n));
        let start = std::time::Instant::now();
        let handles: Vec<_> = (0..n)
            .map(|i| {
                let p = path.clone();
                let off = ((size / n) * i + jitter).min(size - CHUNK);
                std::thread::spawn(move || -> std::io::Result<u64> {
                    let mut f = std::fs::File::open(&p)?;
                    unsafe {
                        libc::fcntl(f.as_raw_fd(), libc::F_NOCACHE, 1);
                    }
                    f.seek(SeekFrom::Start(off))?;
                    let mut buf = vec![0u8; 1 << 20];
                    let mut got = 0u64;
                    while got < CHUNK {
                        let k = f.read(&mut buf)?;
                        if k == 0 {
                            break;
                        }
                        got += k as u64;
                    }
                    Ok(got)
                })
            })
            .collect();
        let mut total = 0u64;
        for h in handles {
            total += h.join().map_err(|_| tr("error.readThread", &[]))?.map_err(|e| e.to_string())?;
        }
        Ok(ReadSpeed { mbps: total as f64 / 1e6 / start.elapsed().as_secs_f64().max(1e-3), size })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// 곡 전체의 소리 크기(EBU R128 통합 라우드니스, LUFS). 음악 크기 맞추기에 쓴다. 137분 mp3가 7초쯤 걸린다.
#[tauri::command]
async fn audio_loudness(path: String) -> Result<f64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let out = ffmpeg_cmd()
            .args(["-hide_banner", "-nostdin", "-i", &path, "-vn", "-af", "ebur128=framelog=quiet", "-f", "null", "-"])
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .output()
            .map_err(|e| e.to_string())?;
        parse_integrated_lufs(&String::from_utf8_lossy(&out.stderr)).ok_or_else(|| tr("error.loudnessUnmeasurable", &[]))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ebur128 요약에서 마지막 "I: -15.8 LUFS" 값을 읽는다
fn parse_integrated_lufs(log: &str) -> Option<f64> {
    log.lines()
        .filter_map(|l| {
            let t = l.trim();
            let v = t.strip_prefix("I:")?.trim().strip_suffix("LUFS")?.trim();
            v.parse::<f64>().ok()
        })
        .last()
}

/// RMS(0~1)를 화면용 0~255로: -48dB 이하는 0, 0dB는 255 (dB에 비례)
fn loudness_level(rms: f64) -> u8 {
    if rms <= 0.0 {
        return 0;
    }
    let db = 20.0 * rms.log10();
    (((db + 48.0) / 48.0).clamp(0.0, 1.0) * 255.0).round() as u8
}

/// 파형: 소리 파일을 1채널 4kHz로 풀어 `buckets`개 구간마다 소리 크기(RMS, dB 눈금 0~255)를 돌려준다.
/// 타임라인 음악 트랙에 그리는 용도라 정밀할 필요는 없다. 137분 mp3도 몇 초면 끝난다.
#[tauri::command]
async fn audio_peaks(path: String, duration: f64, buckets: u32) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Read;
        const RATE: f64 = 4000.0;
        let n = buckets.clamp(1, 100_000) as usize;
        let total = (duration.max(0.001) * RATE).ceil() as usize;
        let mut child = ffmpeg_cmd()
            .args(["-hide_banner", "-loglevel", "error", "-nostdin", "-i", &path, "-vn", "-ac", "1", "-ar", "4000", "-f", "f32le", "-"])
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
        let mut out = child.stdout.take().ok_or("no stdout")?;
        // 구간마다 소리 크기(RMS)를 모은다. 크게 마스터링된 음악은 최대값이 어디서나 비슷해서 파형이 평평해 보이므로 RMS를 쓴다
        let mut sum = vec![0f64; n];
        let mut cnt = vec![0u32; n];
        let mut buf = vec![0u8; 1 << 16];
        let mut carry: Vec<u8> = Vec::new();
        let mut i = 0usize;
        loop {
            let k = out.read(&mut buf).map_err(|e| e.to_string())?;
            if k == 0 {
                break;
            }
            carry.extend_from_slice(&buf[..k]);
            let whole = carry.len() / 4 * 4;
            for c in carry[..whole].chunks_exact(4) {
                let v = f32::from_le_bytes([c[0], c[1], c[2], c[3]]) as f64;
                let b = (i * n / total).min(n - 1);
                sum[b] += v * v;
                cnt[b] += 1;
                i += 1;
            }
            carry.drain(..whole);
        }
        let ok = child.wait().map(|s| s.success()).unwrap_or(false);
        if !ok && i == 0 {
            return Err(tr("error.audioUnreadable", &[]));
        }
        Ok(sum.iter().zip(&cnt).map(|(s, &c)| loudness_level(if c == 0 { 0.0 } else { (s / c as f64).sqrt() })).collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// 패스들을 순서대로 실행하고(마지막이 최종 출력) `render-progress` 이벤트로 전체 진행률을 보낸다.
/// 인자 배열은 TS 명령 생성기가 만든다. 2-pass 로그 파일은 끝난 뒤 정리한다.
#[tauri::command]
fn render(
    app: AppHandle,
    job_id: String,
    passes: Vec<Vec<String>>,
    total_duration: f64,
    pass_log_prefix: Option<String>,
    output_part: String,
    output_final: String,
    parallel: Option<ParallelStage>,
) -> Result<(), String> {
    if passes.is_empty() {
        return Err(tr("error.noPasses", &[]));
    }
    if final_of_part(&output_part).as_deref() != Some(output_final.as_str()) {
        return Err(tr("error.badTempOutput", &[]));
    }
    if let Some(ps) = &parallel {
        if !stage_ok(ps) {
            return Err(tr("error.badParallel", &[]));
        }
        for t in ps.temps.iter().chain(std::iter::once(&ps.list_file)) {
            in_work_dir(t)?;
        }
    }
    app.state::<Parts>().0.lock_safe().insert(job_id.clone(), output_part.clone());
    let n = passes.len() as f64;
    // 동시 인코딩이 있으면 진행률의 90%를 그 단계에, 나머지를 이어 붙이기·음악 단계에
    let w1 = if parallel.is_some() { 0.9 } else { 0.0 };
    std::thread::spawn(move || {
        let mut ok = true;
        let mut error: Option<String> = None;
        if let Some(ps) = &parallel {
            if let Err(e) = run_parallel(&app, &job_id, ps, w1) {
                ok = false;
                error = Some(e);
            }
        }
        let mut passes = passes;
        let mut i = 0;
        let mut retried = false;
        while i < passes.len() {
            if !ok {
                break;
            }
            let args = passes[i].clone();
            let mut child = match ffmpeg_cmd().args(&args).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() {
                Ok(c) => c,
                Err(e) => {
                    ok = false;
                    error = Some(e.to_string());
                    break;
                }
            };
            app.state::<Running>().0.lock_safe().insert(job_id.clone(), child.id());
            spawn_reaper(std::process::id(), child.id(), &[output_part.as_str()]);
            let stdout = child.stdout.take().unwrap();
            let stderr = child.stderr.take().unwrap();

            // stderr는 반드시 비워야 파이프가 막히지 않는다. 마지막 20줄만 보관.
            let tail: Arc<Mutex<VecDeque<String>>> = Arc::new(Mutex::new(VecDeque::new()));
            let tail2 = tail.clone();
            let reader = std::thread::spawn(move || {
                for line in lines_lossy(BufReader::new(stderr)) {
                    let mut t = tail2.lock_safe();
                    if t.len() >= 20 {
                        t.pop_front();
                    }
                    t.push_back(line);
                }
            });

            for line in lines_lossy(BufReader::new(stdout)) {
                if let Some(us) = line.strip_prefix("out_time_us=").and_then(|x| x.trim().parse::<f64>().ok()) {
                    let r = if total_duration > 0.0 { (us / 1e6 / total_duration).clamp(0.0, 1.0) } else { 0.0 };
                    let _ = app.emit(
                        "render-progress",
                        Progress { job_id: job_id.clone(), ratio: w1 + (1.0 - w1) * (i as f64 + r) / n, done: false, ok: true, error: None },
                    );
                }
            }
            let wait = child.wait();
            let pass_ok = wait.as_ref().map(|s| s.success()).unwrap_or(false);
            let _ = reader.join();
            app.state::<Running>().0.lock_safe().remove(&job_id);
            if !pass_ok {
                let tail_text = tail.lock_safe().iter().cloned().collect::<Vec<_>>().join("\n");
                match &wait {
                    Ok(st) => diag::ffmpeg_failed(&format!("render pass {}/{}", i + 1, passes.len()), st, &args, &tail_text),
                    Err(e) => diag::log("ERROR", &format!("ffmpeg wait 실패 [render]: {e}")),
                }
                // 미리 잡아 둔 색인 자리가 모자라 마지막에 실패했으면, 예전 방식(+faststart)으로 그 패스를 한 번 더 한다
                if !retried && tail_text.contains("reserved_moov_size is too small") {
                    if let Some(fallback) = faststart_fallback(&args) {
                        retried = true;
                        let _ = std::fs::remove_file(&output_part);
                        passes[i] = fallback;
                        continue;
                    }
                }
                ok = false;
                error = Some(failure_text(wait.as_ref().ok(), &tail_text));
                break;
            }
            i += 1;
        }
        if let Some(prefix) = pass_log_prefix {
            // 로그 파일 정리: 임시 폴더 안에서 접두사가 같은 파일만
            let prefix = std::path::PathBuf::from(prefix);
            if let (Some(dir), Some(name)) = (prefix.parent(), prefix.file_name().and_then(|n| n.to_str())) {
                if dir == work_dir() {
                    if let Ok(rd) = std::fs::read_dir(dir) {
                        for e in rd.flatten() {
                            if e.file_name().to_string_lossy().starts_with(name) {
                                let _ = std::fs::remove_file(e.path());
                            }
                        }
                    }
                }
            }
        }
        if let Some(ps) = &parallel {
            for t in ps.temps.iter().chain(std::iter::once(&ps.list_file)) {
                let _ = std::fs::remove_file(t);
            }
        }
        // 성공하면 임시 파일을 최종 이름으로, 실패·취소면 임시 파일 삭제 (미완성 파일이 최종 이름으로 남지 않게)
        if ok {
            if let Err(e) = std::fs::rename(&output_part, &output_final) {
                ok = false;
                error = Some(tr("error.renameFailed", &[("error", &e.to_string())]));
                let _ = std::fs::remove_file(&output_part);
            }
        } else {
            let _ = std::fs::remove_file(&output_part);
        }
        remove_part_sidecar(&output_part);
        app.state::<Parts>().0.lock_safe().remove(&job_id);
        let _ = app.emit("render-progress", Progress { job_id, ratio: if ok { 1.0 } else { 0.0 }, done: true, ok, error });
    });
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemInfo {
    chip: String,
    cores: u32,
    memory_gb: u32,
    apple_silicon: bool,
    hw_hevc: bool,
    hw_h264: bool,
    x265: bool,
    x264: bool,
    has_vmaf: bool,
}

fn sysctl(key: &str) -> String {
    Command::new("sysctl")
        .args(["-n", key])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default()
}

fn ffmpeg_list(flag: &str) -> String {
    Command::new(bin("ffmpeg"))
        .args(["-hide_banner", flag])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).into_owned())
        .unwrap_or_default()
}

/// 실행 중인 Mac의 칩/코어/메모리와 사용 가능한 인코더 (추천 설정 판단용)
#[tauri::command]
fn system_info() -> SystemInfo {
    let chip = sysctl("machdep.cpu.brand_string");
    let enc = ffmpeg_list("-encoders");
    SystemInfo {
        apple_silicon: chip.starts_with("Apple"),
        chip,
        cores: sysctl("hw.ncpu").parse().unwrap_or(0),
        memory_gb: (sysctl("hw.memsize").parse::<u64>().unwrap_or(0) / (1024 * 1024 * 1024)) as u32,
        hw_hevc: enc.contains(" hevc_videotoolbox "),
        hw_h264: enc.contains(" h264_videotoolbox "),
        x265: enc.contains(" libx265 "),
        x264: enc.contains(" libx264 "),
        has_vmaf: ffmpeg_list("-filters").contains("libvmaf"),
    }
}

// ───────── 환경 점검 (첫 실행 · 도움말 메뉴) ─────────

/// 점검 대상 인코더 (앱이 쓰는 것)
const CHECK_ENCODERS: [&str; 5] = ["hevc_videotoolbox", "h264_videotoolbox", "libx265", "libx264", "aac"];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CheckReport {
    os_version: String,
    ffmpeg_path: String,
    bundled: bool,
    /// `ffmpeg -version` 첫 줄. 실행 실패면 None
    ffmpeg_version: Option<String>,
    ffmpeg_error: Option<String>,
    ffprobe_ok: bool,
    /// CHECK_ENCODERS 중 이 ffmpeg에 있는 것
    encoders: Vec<String>,
    /// 하드웨어 인코딩 시험 결과: None = 성공, Some(이유) = 실패
    hevc_error: Option<String>,
    h264_error: Option<String>,
    /// 같은 영상끼리 VMAF (정상이면 거의 100). 실패면 None
    vmaf_score: Option<f64>,
    vmaf_error: Option<String>,
    /// 출력 폴더 쓰기 시험 (폴더가 주어진 경우만)
    out_dir: Option<String>,
    out_error: Option<String>,
    out_free_bytes: Option<u64>,
}

/// stderr 끝부분 몇 줄 (오류 표시용)
fn tail(bytes: &[u8]) -> String {
    let s = String::from_utf8_lossy(bytes);
    let lines: Vec<&str> = s.lines().filter(|l| !l.trim().is_empty()).collect();
    lines[lines.len().saturating_sub(3)..].join("\n")
}

/// 짧은 시험 영상(테스트 패턴, 0.2초)을 실제로 인코딩해 본다. 인코더 목록에 있어도 기기가 지원하지 않으면 여기서 실패한다.
fn try_encode(fmt: &str, codec_args: &[&str]) -> Option<String> {
    let graph = format!("testsrc2=s=320x240:r=30:d=0.2,format={fmt}[v]");
    match ffmpeg_cmd()
        .args(["-hide_banner", "-loglevel", "error", "-nostdin", "-filter_complex", &graph, "-map", "[v]"])
        .args(codec_args)
        .args(["-f", "null", "-"])
        .output()
    {
        Ok(o) if o.status.success() => None,
        Ok(o) => Some(tail(&o.stderr)),
        Err(e) => Some(e.to_string()),
    }
}

fn parse_vmaf_score(text: &str) -> Option<f64> {
    text.lines().find_map(|l| l.split("VMAF score:").nth(1)).and_then(|v| v.trim().parse().ok())
}

/// 출력 폴더에 시험 파일을 썼다 지우고, 남은 용량을 잰다.
/// 시험 파일은 숨은 하위 폴더 안에 쓰고 폴더째 지운다: Finder 등으로 띄운 앱이 쓴 파일에는 macOS가
/// `com.apple.provenance` 확장 속성을 붙이고, SMB 볼륨은 그것을 짝 파일(`._이름`)에 담는데, 파일을 지워도 짝 파일이 남는다 (encode-optimization-plan.md 16절).
fn check_out_dir(dir: &str) -> (Option<String>, Option<u64>) {
    if let Err(e) = ensure_dir(dir.to_string()) {
        return (Some(e), None);
    }
    if let Err(e) = write_probe(std::path::Path::new(dir)) {
        return (Some(tr("error.notWritable", &[("error", &e.to_string())])), None);
    }
    (None, free_bytes(dir))
}

/// base 안의 숨은 시험 폴더에 작은 파일을 쓰고, 폴더째(짝 파일까지) 지운다
fn write_probe(base: &std::path::Path) -> std::io::Result<()> {
    let name = format!(".dadumi-check-{}", std::process::id());
    let res = std::fs::create_dir(base.join(&name))
        .or_else(|e| if e.kind() == std::io::ErrorKind::AlreadyExists { Ok(()) } else { Err(e) })
        .and_then(|_| std::fs::write(base.join(&name).join("t"), b"ok"));
    clean_test_dir_soon(base, &name);
    res
}

fn free_bytes(dir: &str) -> Option<u64> {
    let c = std::ffi::CString::new(dir).ok()?;
    let mut st: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(c.as_ptr(), &mut st) } != 0 {
        return None;
    }
    Some(st.f_bavail as u64 * st.f_frsize as u64)
}

/// 폴더가 있는 디스크의 남은 용량(바이트). 동시 인코딩 임시 파일이 들어갈지 판단용
#[tauri::command]
fn free_space(dir: String) -> Option<u64> {
    free_bytes(&dir)
}

/// 앱이 쓰는 구성요소가 이 Mac에서 실제로 동작하는지 점검한다 (1초 안팎)
#[tauri::command]
async fn self_check(out_dir: Option<String>) -> Result<CheckReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (ffmpeg_version, ffmpeg_error) = match ffmpeg_cmd().args(["-hide_banner", "-version"]).output() {
            Ok(o) if o.status.success() => (String::from_utf8_lossy(&o.stdout).lines().next().map(String::from), None),
            Ok(o) => (None, Some(tail(&o.stderr))),
            Err(e) => (None, Some(e.to_string())),
        };
        let ok = ffmpeg_version.is_some();
        let ffprobe_ok = Command::new(bin("ffprobe")).arg("-version").output().is_ok_and(|o| o.status.success());
        let list = if ok { ffmpeg_list("-encoders") } else { String::new() };
        let encoders: Vec<String> = CHECK_ENCODERS.iter().filter(|e| list.contains(&format!(" {e} "))).map(|e| e.to_string()).collect();
        let has = |e: &str| encoders.iter().any(|x| x == e);
        let skip = || Some(tr("error.noEncoder", &[]));
        let hevc_error = if has("hevc_videotoolbox") {
            try_encode("p010le", &["-c:v", "hevc_videotoolbox", "-q:v", "60", "-profile:v", "main10"])
        } else {
            skip()
        };
        let h264_error = if has("h264_videotoolbox") { try_encode("yuv420p", &["-c:v", "h264_videotoolbox", "-b:v", "2M"]) } else { skip() };
        let (vmaf_score, vmaf_error) = if !ok {
            (None, Some(tr("error.ffmpegUnrunnable", &[])))
        } else {
            match ffmpeg_cmd()
                .args(["-hide_banner", "-nostdin", "-filter_complex", "testsrc2=s=320x240:r=30:d=0.3,format=yuv420p,split[a][b];[a][b]libvmaf=n_threads=2"])
                .args(["-f", "null", "-"])
                .output()
            {
                Ok(o) => match parse_vmaf_score(&String::from_utf8_lossy(&o.stderr)) {
                    Some(s) => (Some(s), None),
                    None => (None, Some(tail(&o.stderr))),
                },
                Err(e) => (None, Some(e.to_string())),
            }
        };
        let (out_error, out_free_bytes) = match out_dir.as_deref() {
            Some(d) if !d.is_empty() => check_out_dir(d),
            _ => (None, None),
        };
        // 배포 전 스모크(build-release.py)가 읽는 한 줄. 결과를 로그에도 남긴다
        diag::log(
            if ok && ffprobe_ok && hevc_error.is_none() { "INFO" } else { "WARN" },
            &format!(
                "self_check ffmpeg={} ffprobe={} hevc={} h264={} vmaf={}",
                if ok { "ok" } else { "fail" },
                if ffprobe_ok { "ok" } else { "fail" },
                if hevc_error.is_none() { "ok" } else { "fail" },
                if h264_error.is_none() { "ok" } else { "fail" },
                if vmaf_error.is_none() { "ok" } else { "fail" },
            ),
        );
        CheckReport {
            os_version: sysctl("kern.osproductversion"),
            ffmpeg_path: bin("ffmpeg"),
            bundled: bundled("ffmpeg").is_some(),
            ffmpeg_version,
            ffmpeg_error,
            ffprobe_ok,
            encoders,
            hevc_error,
            h264_error,
            vmaf_score,
            vmaf_error,
            out_dir,
            out_error,
            out_free_bytes,
        }
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn cancel_render(running: State<'_, Running>, job_id: String) -> Result<(), String> {
    // 동시 인코딩 중이면 "job#0", "job#1"… 도 함께 종료
    let prefix = format!("{job_id}#");
    let pids: Vec<u32> = running.0.lock_safe().iter().filter(|(k, _)| **k == job_id || k.starts_with(&prefix)).map(|(_, v)| *v).collect();
    // 바로 끝낸다(KILL): 쓰던 임시 파일(.part)은 어차피 지운다. TERM이면 ffmpeg가 파일을 마무리하느라
    // NAS에서 수십 초 더 걸렸다 (faststart 시절 32초, 지금도 TERM 9초 / KILL 8초, 10절)
    for pid in pids {
        Command::new("kill").args(["-KILL", &pid.to_string()]).status().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn queue_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("queue.json"))
}

/// 큐를 파일에 저장 (임시 파일에 쓴 뒤 rename — 도중 종료돼도 깨지지 않게)
#[tauri::command]
fn save_queue(app: AppHandle, json: String) -> Result<(), String> {
    let path = queue_file(&app)?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
    std::fs::rename(tmp, path).map_err(|e| e.to_string())
}

#[tauri::command]
fn load_queue(app: AppHandle) -> Result<String, String> {
    let path = queue_file(&app)?;
    Ok(std::fs::read_to_string(path).unwrap_or_else(|_| "[]".to_string()))
}

/// 검증용: DADUMI_SMOKE_DIR 환경변수가 있으면 실행 인자 영상으로 작업 1개를 자동 적재한다 (평소에는 None)
#[tauri::command]
fn smoke_dir() -> Option<String> {
    std::env::var("DADUMI_SMOKE_DIR").ok().filter(|d| !d.is_empty())
}

/// 검증용: 시험 모드에서 돌릴 시나리오 (DADUMI_SMOKE_SCENARIO: h264 / long / cancel). 없으면 기본 작업 3개
#[tauri::command]
fn smoke_scenario() -> Option<String> {
    std::env::var("DADUMI_SMOKE_SCENARIO").ok().filter(|d| !d.is_empty())
}

/// 검증용: 시험 모드의 기록 한 줄을 DADUMI_SMOKE_LOG 파일에 덧붙인다 (시험 모드가 아니면 아무것도 하지 않음)
#[tauri::command]
fn smoke_log(line: String) {
    use std::io::Write;
    let Some(path) = smoke_dir().and(std::env::var("DADUMI_SMOKE_LOG").ok().filter(|p| !p.is_empty())) else { return };
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(f, "{line}");
    }
}

// ───────── 프로젝트 파일 ─────────

/// 프로젝트 파일 확장자. 이전 이름(MiniCut) 때 만든 .minicut 파일도 열고 저장할 수 있다.
const PROJECT_EXTS: [&str; 2] = [".dadumi", ".minicut"];

fn project_path_ok(path: &str) -> Result<(), String> {
    if PROJECT_EXTS.iter().any(|e| path.ends_with(e) && path.len() > e.len()) {
        Ok(())
    } else {
        Err(tr("error.notProjectFile", &[]))
    }
}

// ───────── 이전 이름(MiniCut)에서 옮기기 ─────────

/// 앱 식별자 (tauri.conf.json의 identifier와 같아야 함 — 테스트로 확인)
const APP_ID: &str = "com.pathcosmos.dadumi";
/// 이전 이름(MiniCut) 때의 식별자
const LEGACY_ID: &str = "com.lanco.minicut";

fn copy_dir(from: &std::path::Path, to: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        let t = e.file_type()?;
        let dst = to.join(e.file_name());
        if t.is_dir() {
            copy_dir(&e.path(), &dst)?;
        } else if t.is_file() {
            std::fs::copy(e.path(), &dst)?;
        }
    }
    Ok(())
}

/// 이전 식별자의 앱 데이터(큐·자동 보관은 Application Support, 설정·프리셋·최근 프로젝트는 WebKit 저장소)를
/// 새 식별자 폴더로 한 번 복사한다. 새 폴더가 이미 있으면 아무것도 하지 않고, 원래 폴더는 그대로 둔다.
/// 화면(WebView)이 저장소를 열기 전에 실행해야 하므로 run() 맨 앞에서 부른다.
fn migrate_legacy_data(library: &std::path::Path) {
    for sub in ["Application Support", "WebKit"] {
        let (old, new) = (library.join(sub).join(LEGACY_ID), library.join(sub).join(APP_ID));
        if old.is_dir() && !new.exists() {
            let _ = copy_dir(&old, &new);
        }
    }
    let support = library.join("Application Support").join(APP_ID);
    let (o, n) = (support.join("current-project.minicut"), support.join("current-project.dadumi"));
    if o.is_file() && !n.exists() {
        let _ = std::fs::rename(o, n);
    }
}

/// 임시 파일에 쓴 뒤 이름 변경 (도중 종료돼도 기존 파일이 깨지지 않게)
fn write_atomic(path: &std::path::Path, text: &str) -> Result<(), String> {
    let tmp = path.with_extension("dadumi-tmp");
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_project_file(path: String) -> Result<String, String> {
    project_path_ok(&path)?;
    std::fs::read_to_string(&path).map_err(|e| tr("error.openProject", &[("error", &e.to_string())]))
}

#[tauri::command]
fn write_project_file(path: String, json: String) -> Result<(), String> {
    project_path_ok(&path)?;
    write_atomic(std::path::Path::new(&path), &json).map_err(|e| tr("error.saveProject", &[("error", &e.to_string())]))
}

fn current_project_file(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("current-project.dadumi"))
}

/// 자동 저장 슬롯: 앱을 다시 켜면 마지막 편집 상태를 복원한다
#[tauri::command]
fn save_current_project(app: AppHandle, json: String) -> Result<(), String> {
    write_atomic(&current_project_file(&app)?, &json)
}

#[tauri::command]
fn load_current_project(app: AppHandle) -> Result<Option<String>, String> {
    Ok(std::fs::read_to_string(current_project_file(&app)?).ok())
}

/// 경로마다 파일이 있는지 (원본 없음 표시용: 외장 드라이브 분리, 삭제, 이동)
#[tauri::command]
fn paths_exist(paths: Vec<String>) -> Vec<bool> {
    paths.iter().map(|p| file_present(std::path::Path::new(p))).collect()
}

/// 파일이 있는지. macOS가 접근을 막아(개인정보 보호) 정보를 못 읽은 경우는 "있음"으로 본다:
/// 없다고 하면 "원본 없음(드라이브 분리)"으로 잘못 보이고, 실제로 열 때 권한 안내가 나온다.
fn file_present(p: &std::path::Path) -> bool {
    match std::fs::metadata(p) {
        Ok(m) => m.is_file(),
        Err(e) => e.kind() == std::io::ErrorKind::PermissionDenied,
    }
}

/// 시스템 설정의 개인정보 보호 > 파일 및 폴더 (macOS가 파일 접근을 막았을 때 안내 버튼)
#[tauri::command]
fn open_privacy_settings() -> Result<(), String> {
    Command::new("open")
        .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders")
        .status()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// 앱 메뉴: 카테고리별 구성. 앱 동작은 "menu-command" 이벤트로 화면에 전달한다.
/// B·I·O·Delete 같은 한 글자 단축키는 메뉴에 걸면 입력칸 타이핑을 가로채므로 이름에 안내만 하고 실제 처리는 편집기가 한다.
/// 문구는 지금 언어로 만든다 (언어를 바꾸면 메뉴 전체를 다시 만든다).
/// 정보 창(Dadumi > Dadumi에 관하여) 내용. 버전은 이 실행 파일에 컴파일된 값을 직접 넣는다:
/// 비워 두면 macOS가 번들의 Info.plist를 읽는데, 앱을 켜 둔 채 새 버전으로 바꾸면 그 사이 바뀐 번들 정보를 보여 줄 수 있다.
/// 지금 실행 중인 코드의 버전이 정확하다
fn about_metadata() -> tauri::menu::AboutMetadata<'static> {
    tauri::menu::AboutMetadata {
        name: Some("Dadumi".into()),
        version: Some(env!("CARGO_PKG_VERSION").into()),
        // 괄호 속 빌드 번호는 같은 값이라 숨긴다
        short_version: Some(String::new()),
        copyright: Some("© 2026 pathcosmos".into()),
        credits: Some("pathcosmos · lanco.gh@gmail.com\nhttps://github.com/pathcosmos/dadumi".into()),
        ..Default::default()
    }
}

// ───────── 진단 정보 내보내기 (docs/stability-plan.md 2단계) ─────────

/// 진단 zip의 info.txt: 버전·OS·기기·ffmpeg (경로는 build_zip이 마스킹)
fn diagnostics_info() -> String {
    let ffmpeg = bin("ffmpeg");
    let ff_ver = Command::new(&ffmpeg)
        .arg("-version")
        .output()
        .ok()
        .and_then(|o| String::from_utf8_lossy(&o.stdout).lines().next().map(str::to_string))
        .unwrap_or_else(|| "실행 실패".into());
    let lang = i18n::current();
    format!(
        "Dadumi {}\nmacOS {} ({})\n아키텍처 {}\n칩 {}\n메모리 {} GB\nffmpeg {} ({})\n{}\n언어 {}\n",
        env!("CARGO_PKG_VERSION"),
        sysctl("kern.osproductversion"),
        sysctl("kern.osversion"),
        std::env::consts::ARCH,
        sysctl("machdep.cpu.brand_string"),
        sysctl("hw.memsize").parse::<u64>().unwrap_or(0) / (1024 * 1024 * 1024),
        ffmpeg,
        if bundled("ffmpeg").is_some() { "앱에 포함" } else { "시스템" },
        ff_ver,
        lang,
    )
}

fn export_diagnostics_to(path: &std::path::Path) -> Result<(), String> {
    let dir = diag::default_dir().ok_or("HOME 없음")?;
    diag::build_zip(&dir, path, &diagnostics_info())
}

/// 진단 정보(zip)를 path에 만든다. 어디에도 보내지 않는다.
#[tauri::command]
async fn export_diagnostics(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || export_diagnostics_to(std::path::Path::new(&path))).await.map_err(|e| e.to_string())?
}

/// `dadumi --export-diagnostics <파일.zip>`: 창 없이 진단 정보를 만든다 (앱이 켜지지 않을 때 지원용)
pub fn export_diagnostics_cli(path: &str) -> i32 {
    match export_diagnostics_to(std::path::Path::new(path)) {
        Ok(()) => {
            println!("{path}");
            0
        }
        Err(e) => {
            eprintln!("{e}");
            1
        }
    }
}

fn build_menu(h: &AppHandle, pref: &str) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem as P, Submenu};
    let t = |key: &str| tr(key, &[]);
    let item = |id: &str, key: &str, accel: Option<&str>| MenuItem::with_id(h, format!("dadumi-{id}"), t(key), true, accel);
    // 편집기의 한 글자 단축키(B, I, O, Space, Esc …)를 쓰는 항목. 메뉴 단축키로 걸면 입력칸에서 글자를 칠 때도
    // 메뉴가 키를 가로채므로(프로젝트 이름에 b를 치면 자르기) 단축키는 편집기가 처리하고, 메뉴에는 이름만 둔다.
    // 예전처럼 이름 뒤에 "        B"를 붙이면 접근성 이름까지 바뀌어 AI 에이전트가 이름으로 메뉴를 찾지 못했다.
    // 단축키는 도움말 › 키보드 단축키와 편집기 버튼의 도움말에 있다
    let hinted = |id: &str, key: &str, _shortcut: &str| item(id, key, None);
    let sep = || P::separator(h);

    let app_menu = Submenu::with_items(
        h,
        "Dadumi",
        true,
        &[
            &P::about(h, Some(&t("menu.app.about")), Some(about_metadata()))?,
            &sep()?,
            &P::services(h, Some(&t("menu.app.services")))?,
            &sep()?,
            &P::hide(h, Some(&t("menu.app.hide")))?,
            &P::hide_others(h, Some(&t("menu.app.hideOthers")))?,
            &P::show_all(h, Some(&t("menu.app.showAll")))?,
            &sep()?,
            // macOS 기본 Quit은 종료 가로채기를 거치지 않으므로 일반 항목으로 (인코딩 중이면 확인)
            &MenuItem::with_id(h, "dadumi-quit", t("menu.app.quit"), true, Some("CmdOrCtrl+Q"))?,
        ],
    )?;
    let file = Submenu::with_items(
        h,
        t("menu.file.title"),
        true,
        &[
            &item("new", "menu.file.new", Some("CmdOrCtrl+N"))?,
            &item("open", "menu.file.open", Some("CmdOrCtrl+O"))?,
            &sep()?,
            &item("save", "menu.file.save", Some("CmdOrCtrl+S"))?,
            &item("save-as", "menu.file.saveAs", Some("Shift+CmdOrCtrl+S"))?,
            &sep()?,
            &item("add-video", "menu.file.addVideo", Some("Shift+CmdOrCtrl+I"))?,
            &item("add-music", "menu.file.addMusic", Some("Shift+CmdOrCtrl+M"))?,
            &sep()?,
            &P::close_window(h, Some(&t("menu.file.closeWindow")))?,
        ],
    )?;
    let edit = Submenu::with_items(
        h,
        t("menu.edit.title"),
        true,
        &[
            &item("undo", "menu.edit.undo", Some("CmdOrCtrl+Z"))?,
            &item("redo", "menu.edit.redo", Some("Shift+CmdOrCtrl+Z"))?,
            &sep()?,
            &P::cut(h, Some(&t("menu.edit.cut")))?,
            &P::copy(h, Some(&t("menu.edit.copy")))?,
            &P::paste(h, Some(&t("menu.edit.paste")))?,
            &P::select_all(h, Some(&t("menu.edit.selectAll")))?,
            &sep()?,
            &hinted("split", "menu.edit.split", "B")?,
            &hinted("delete-pieces", "menu.edit.deletePieces", "Delete")?,
            &item("merge-selected", "menu.edit.mergeSelected", None)?,
            &item("merge-all", "menu.edit.mergeAll", None)?,
            &sep()?,
            &item("select-pieces", "menu.edit.selectPieces", None)?,
            &hinted("clear-selection", "menu.edit.clearSelection", "Esc")?,
        ],
    )?;
    let playback = Submenu::with_items(
        h,
        t("menu.playback.title"),
        true,
        &[
            &hinted("play", "menu.playback.play", "Space")?,
            &hinted("go-start", "menu.playback.goStart", "Home")?,
            &hinted("go-end", "menu.playback.goEnd", "End")?,
            &sep()?,
            &hinted("mark-in", "menu.playback.markIn", "I")?,
            &hinted("mark-out", "menu.playback.markOut", "O")?,
            &item("cut-range", "menu.playback.cutRange", None)?,
        ],
    )?;
    let encode = Submenu::with_items(
        h,
        t("menu.encode.title"),
        true,
        &[
            &item("enqueue", "menu.encode.enqueue", Some("CmdOrCtrl+E"))?,
            &sep()?,
            &item("queue-pause", "menu.encode.queuePause", None)?,
            &item("clear-finished", "menu.encode.clearFinished", None)?,
            &sep()?,
            &item("recommend", "menu.encode.recommend", None)?,
        ],
    )?;
    // 언어: 자동 + 언어 이름(그 언어로 쓴 이름이라 번역하지 않는다). 체크 = 지금 설정
    let mut langs = vec![CheckMenuItem::with_id(h, format!("{LANG_MENU_PREFIX}auto"), t("menu.view.languageAuto"), true, pref == "auto", None::<&str>)?];
    for (code, name) in i18n::LANGUAGES {
        langs.push(CheckMenuItem::with_id(h, format!("{LANG_MENU_PREFIX}{code}"), name, true, pref == code, None::<&str>)?);
    }
    let lang_sep = sep()?;
    let mut lang_items: Vec<&dyn IsMenuItem<tauri::Wry>> = vec![&langs[0], &lang_sep];
    lang_items.extend(langs[1..].iter().map(|m| m as &dyn IsMenuItem<tauri::Wry>));
    let language = Submenu::with_items(h, t("menu.view.language"), true, &lang_items)?;
    let view = Submenu::with_items(h, t("menu.view.title"), true, &[&P::fullscreen(h, Some(&t("menu.view.fullscreen")))?, &sep()?, &language])?;
    // 업데이트: 켤 때 새 버전을 찾았으면 맨 위에 "Dadumi X 설치…"를 둔다 (set_update_available)
    let found = h.state::<UpdateFound>().0.lock().map(|g| g.clone()).unwrap_or(None);
    let install = match &found {
        Some(v) => Some(MenuItem::with_id(h, "dadumi-update-install", tr("menu.update.install", &[("version", v)]), true, None::<&str>)?),
        None => None,
    };
    let (check, page, update_sep) = (item("check-update", "menu.update.check", None)?, item("release-page", "menu.update.releasePage", None)?, sep()?);
    let mut update_items: Vec<&dyn IsMenuItem<tauri::Wry>> = Vec::new();
    if let Some(i) = &install {
        update_items.push(i);
        update_items.push(&update_sep);
    }
    update_items.push(&check);
    update_items.push(&page);
    let update = Submenu::with_items(h, t("menu.update.title"), true, &update_items)?;
    let window = Submenu::with_items(
        h,
        t("menu.window.title"),
        true,
        &[&P::minimize(h, Some(&t("menu.window.minimize")))?, &P::maximize(h, Some(&t("menu.window.zoom")))?],
    )?;
    let help = Submenu::with_items(
        h,
        t("menu.help.title"),
        true,
        &[
            &item("shortcuts", "menu.help.shortcuts", Some("CmdOrCtrl+/"))?,
            &item("self-check", "menu.help.selfCheck", None)?,
            &sep()?,
            &item("export-diagnostics", "menu.help.exportDiagnostics", None)?,
        ],
    )?;
    Menu::with_items(h, &[&app_menu, &file, &edit, &playback, &encode, &view, &update, &window, &help])
}

// ───────── 언어 ─────────

/// 언어 메뉴 항목 id 접두사 ("menu-command"로 화면에 보내지 않는다)
const LANG_MENU_PREFIX: &str = "lang-";

/// 언어 설정 파일: 앱 설정 폴더의 `language` ("auto" 또는 언어 코드)
fn language_file(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("language"))
}

/// 지금 언어 상태 (pref = "auto" 또는 코드, lng = 실제로 쓰는 언어, system = macOS 선호 언어)
#[tauri::command]
fn get_language(app: AppHandle) -> i18n::LanguageInfo {
    let pref = language_file(&app).map(|p| i18n::read_pref(&p)).unwrap_or("auto");
    let system = i18n::system_languages();
    i18n::LanguageInfo { pref: pref.to_string(), lng: i18n::current().to_string(), system }
}

/// 언어 바꾸기: 저장 → 적용 → 메뉴 다시 만들기 → 화면에 "language-changed" 알림
#[tauri::command]
fn set_language(app: AppHandle, pref: String) -> Result<i18n::LanguageInfo, String> {
    let Some(pref) = i18n::normalize_pref(&pref) else {
        return Err(tr("error.badLanguage", &[("pref", &pref)]));
    };
    if let Some(p) = language_file(&app) {
        i18n::write_pref(&p, pref).map_err(|e| e.to_string())?;
    }
    let info = i18n::apply(pref);
    build_menu(&app, pref).and_then(|m| app.set_menu(m)).map_err(|e| e.to_string())?;
    let _ = app.emit("language-changed", info.clone());
    Ok(info)
}

// ───────── 업데이트 ─────────

/// 켤 때 확인해서 찾은 새 버전 (업데이트 메뉴에 설치 항목을 보이려고)
#[derive(Default)]
struct UpdateFound(std::sync::Mutex<Option<String>>);

/// 화면이 새 버전을 찾았거나(Some) 없을 때(None) 알린다 → 업데이트 메뉴를 다시 만든다
#[tauri::command]
fn set_update_available(app: AppHandle, version: Option<String>) -> Result<(), String> {
    {
        let found = app.state::<UpdateFound>();
        let mut g = found.0.lock().map_err(|e| e.to_string())?;
        if *g == version {
            return Ok(());
        }
        *g = version;
    }
    let pref = language_file(&app).map(|p| i18n::read_pref(&p)).unwrap_or("auto");
    build_menu(&app, pref).and_then(|m| app.set_menu(m)).map(|_| ()).map_err(|e| e.to_string())
}

// ───────── 출력 폴더 ─────────

/// 기본 출력 폴더: ~/Movies/Dadumi
#[tauri::command]
fn default_output_dir() -> Option<String> {
    std::env::var("HOME").ok().map(|h| format!("{h}/Movies/Dadumi"))
}

/// 출력 폴더가 없으면 만든다 (홈 폴더나 외장 볼륨 아래만)
#[tauri::command]
fn ensure_dir(path: String) -> Result<(), String> {
    let home = std::env::var("HOME").unwrap_or_default();
    let ok = (!home.is_empty() && path.starts_with(&format!("{home}/"))) || path.starts_with("/Volumes/") || path.starts_with("/private/tmp/") || path.starts_with("/tmp/");
    if !ok || path.contains("/../") {
        return Err(tr("error.outDirPlace", &[]));
    }
    // /Volumes 아래 드라이브가 연결돼 있지 않으면 만들려다 "Permission denied"가 나므로 먼저 알려 준다
    if let Some(vol) = unmounted_volume(&path) {
        return Err(tr("error.driveNotConnected", &[("volume", &vol)]));
    }
    std::fs::create_dir_all(&path).map_err(|e| tr("error.outDirCreate", &[("error", &e.to_string())]))
}

/// /Volumes/<이름>/… 경로인데 그 드라이브가 연결돼 있지 않으면 드라이브 이름
fn unmounted_volume(path: &str) -> Option<String> {
    let rest = path.strip_prefix("/Volumes/")?;
    let name = rest.split('/').next().filter(|n| !n.is_empty())?;
    (!std::path::Path::new("/Volumes").join(name).is_dir()).then(|| name.to_string())
}

/// Finder에서 파일 위치 보기
#[tauri::command]
fn reveal_in_finder(path: String) -> Result<(), String> {
    if !std::path::Path::new(&path).exists() {
        return Err(tr("error.fileMissing", &[]));
    }
    Command::new("open").args(["-R", &path]).status().map_err(|e| e.to_string())?;
    Ok(())
}

// ───────── 색 분석 ─────────

#[derive(Serialize, Debug, PartialEq)]
struct ColorSample {
    lo: f64,
    hi: f64,
    avg: f64,
    sat: f64,
    /// 화면 위쪽 1/3의 파란 하늘 정도 (0~1). 맑은 날 스타일을 추천할 때 쓴다
    #[serde(skip_serializing_if = "Option::is_none")]
    sky: Option<f64>,
}

/// 위쪽 1/3의 밝기·색차 평균(8bit)으로 파란 하늘 정도를 0~1로.
/// 파란 하늘은 U(Cb)가 128보다 크고 V(Cr)가 작다. 어두우면(밤·터널) 하늘로 보지 않는다.
/// 실제 맑은 날 주행 영상: U 148~163 / V 94~106 → 0.85~1, 흐리거나 하늘이 적으면 0.4 아래.
fn sky_score(y: f64, u: f64, v: f64) -> f64 {
    if y < 90.0 {
        return 0.0;
    }
    let blue = ((u - 128.0).max(0.0) + (128.0 - v).max(0.0)) / 2.0;
    (blue / 25.0).clamp(0.0, 1.0)
}

/// ffmpeg signalstats(metadata=print) 출력에서 밝기 10%/90%/평균, 평균 채도를 읽는다 (값/255).
/// 출력이 두 묶음이면(전체 → 위쪽 1/3 순서) 두 번째 묶음으로 하늘 정도를 잰다.
fn parse_signalstats(text: &str) -> Option<ColorSample> {
    // 줄 앞의 "[Parsed_metadata_N @ 0x…]"로 어느 metadata 필터가 찍었는지 나눈다
    let mut groups: Vec<&str> = Vec::new();
    for l in text.lines().filter(|l| l.contains("lavfi.signalstats.")) {
        let tag = l.split(']').next().unwrap_or("");
        if !groups.contains(&tag) {
            groups.push(tag);
        }
    }
    let get = |g: usize, k: &str| -> Option<f64> {
        let key = format!("lavfi.signalstats.{k}=");
        let tag = *groups.get(g)?;
        text.lines()
            .filter(|l| l.split(']').next().unwrap_or("") == tag)
            .find_map(|l| l.split(&key).nth(1))
            .and_then(|v| v.trim().parse().ok())
    };
    let sky = if groups.len() > 1 { Some(sky_score(get(1, "YAVG")?, get(1, "UAVG")?, get(1, "VAVG")?)) } else { None };
    Some(ColorSample { lo: get(0, "YLOW")? / 255.0, hi: get(0, "YHIGH")? / 255.0, avg: get(0, "YAVG")? / 255.0, sat: get(0, "SATAVG")?, sky })
}

/// 파일의 여러 지점에서 프레임 하나씩 뽑아 색 통계를 잰다 (출력과 같은 리미티드 레인지로 변환 후).
/// 파일을 넣을 때 백그라운드로 실행해 클립별 고정 보정값을 만든다.
#[tauri::command]
async fn analyze_color(path: String, duration: f64, samples: u32) -> Result<Vec<ColorSample>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let n = samples.clamp(1, 24);
        let mut out = Vec::new();
        for k in 0..n {
            let t = duration * (k as f64 + 0.5) / n as f64;
            let o = ffmpeg_cmd()
                .args(["-hide_banner", "-nostdin", "-ss", &format!("{t:.3}"), "-i", &path, "-frames:v", "1", "-an"])
                // 전체 프레임 통계를 찍은 뒤, 위쪽 1/3만 잘라 다시 찍는다 (하늘 정도)
                .args(["-vf", "scale=640:-2:out_range=limited,format=yuv420p,signalstats,metadata=print,crop=iw:ih/3:0:0,signalstats,metadata=print", "-f", "null", "-"])
                .output()
                .map_err(|e| e.to_string())?;
            if let Some(s) = parse_signalstats(&String::from_utf8_lossy(&o.stderr)) {
                out.push(s);
            }
        }
        if out.is_empty() {
            Err(tr("error.colorFrame", &[]))
        } else {
            Ok(out)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// 색 스타일 비교용: 원본 한 프레임에 필터를 적용해 JPG로 만든다 (실제 인코딩과 같은 ffmpeg 필터 → 정확한 미리보기).
/// 결과는 작업 폴더(앱 시작 때 비워짐)에 저장하고 경로를 돌려준다.
#[tauri::command]
async fn render_frame(path: String, time: f64, filter: String, name: String) -> Result<String, String> {
    if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(tr("error.badName", &[]));
    }
    let dir = work_dir().join("frames");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let out = dir.join(format!("{name}.jpg"));
    let out_s = out.to_string_lossy().into_owned();
    let vf = if filter.is_empty() {
        "scale=640:-2:out_range=limited,format=yuv420p".to_string()
    } else {
        format!("scale=640:-2:out_range=limited,format=yuv420p,{filter}")
    };
    let o2 = out_s.clone();
    let st = tauri::async_runtime::spawn_blocking(move || {
        ffmpeg_cmd()
            .args(["-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-ss", &format!("{time:.3}"), "-i", &path, "-frames:v", "1", "-an"])
            .args(["-vf", &vf, "-q:v", "3", &o2])
            .output()
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;
    if !st.status.success() {
        return Err(tr("error.frameRender", &[("error", &String::from_utf8_lossy(&st.stderr))]));
    }
    Ok(out_s)
}

/// 썸네일 형식이 바뀌면 올린다 (예전 캐시는 다른 폴더가 되어 정리 때 지워진다)
const THUMB_VERSION: u32 = 1;
/// 썸네일 높이(px). 타임라인 칸(38px)과 마우스 미리보기(90px)를 레티나에서 또렷하게
const THUMB_HEIGHT: u32 = 144;
/// 썸네일 캐시 한도: 이보다 크면 오래 안 쓴 파일 것부터 지운다. 1시간 영상(2초마다)이 15MB 안팎
const THUMB_CACHE_MAX: u64 = 1 << 30;
/// 이만큼 안 쓴 썸네일은 지운다 (초)
const THUMB_MAX_AGE: u64 = 60 * 24 * 3600;

#[derive(Serialize, Deserialize, Debug, PartialEq, Clone, Default)]
struct Thumbs {
    /// 그림 폴더: 0001.jpg부터 times 순서대로 (files가 있으면 그 이름들)
    dir: String,
    /// 그림마다 원본 시각(초): 그 자리의 키프레임
    times: Vec<f64>,
    /// 그림 파일 이름 (times와 같은 순서). 없으면 0001.jpg부터 차례로. 먼저 만든 그림(q_…)이 섞인 만드는 중에만 쓴다
    #[serde(default, skip_serializing_if = "Option::is_none")]
    files: Option<Vec<String>>,
    /// 아직 만드는 중 (다 만든 결과는 false)
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    partial: bool,
    /// 만드는 중일 때 그림이 있는 원본 구간들(초). 이 밖은 아직 그림이 없다
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    covered: Vec<(f64, f64)>,
}

/// 먼저 만든 그림 (타임라인에서 쓰는 구간): 폴더의 quick.json
#[derive(Serialize, Deserialize, Debug, PartialEq, Clone, Default)]
struct QuickThumbs {
    times: Vec<f64>,
    files: Vec<String>,
    covered: Vec<(f64, f64)>,
}

fn thumbs_root(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("thumbs"))
}

/// 캐시 폴더 이름: 경로·크기·수정 시각·간격이 같으면 같은 이름 (파일이 바뀌면 새로 만든다)
fn thumb_key(path: &str, len: u64, mtime: u64, step: f64) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    (THUMB_VERSION, path, len, mtime, (step * 1000.0).round() as u64).hash(&mut h);
    format!("{:016x}", h.finish())
}

/// ffmpeg showinfo 로그에서 내보낸 그림마다의 시각(pts_time)을 순서대로 읽는다
fn parse_showinfo_times(log: &str) -> Vec<f64> {
    log.lines()
        .filter(|l| l.contains("Parsed_showinfo") && l.contains(" n:"))
        .filter_map(|l| l.split("pts_time:").nth(1)?.split_whitespace().next()?.parse().ok())
        .collect()
}

/// 캐시(썸네일·미리보기 사본) 정리: 다 못 만든 폴더(index.json 없음)는 하루, 다 만든 것은 마지막으로 쓴 지 60일이 지나면 지운다.
/// 남은 것이 한도보다 크면 오래 안 쓴 것부터 지운다. 지운 폴더 수를 돌려준다
fn prune_cache(root: &std::path::Path, max_bytes: u64, max_age: u64, now: std::time::SystemTime) -> usize {
    let Ok(rd) = std::fs::read_dir(root) else { return 0 };
    let mut kept: Vec<(std::time::SystemTime, u64, std::path::PathBuf)> = Vec::new();
    let mut removed = 0;
    for e in rd.flatten() {
        let dir = e.path();
        if !dir.is_dir() {
            continue;
        }
        let index = std::fs::metadata(dir.join("index.json")).and_then(|m| m.modified()).ok();
        let used = index.or_else(|| e.metadata().and_then(|m| m.modified()).ok()).unwrap_or(now);
        let age = now.duration_since(used).map(|d| d.as_secs()).unwrap_or(0);
        if age > if index.is_some() { max_age } else { 24 * 3600 } {
            if std::fs::remove_dir_all(&dir).is_ok() {
                removed += 1;
            }
            continue;
        }
        let size = std::fs::read_dir(&dir).map(|r| r.flatten().filter_map(|f| f.metadata().ok()).map(|m| m.len()).sum()).unwrap_or(0);
        kept.push((used, size, dir));
    }
    kept.sort_by_key(|k| k.0);
    let mut total: u64 = kept.iter().map(|k| k.1).sum();
    for (_, size, dir) in kept {
        if total <= max_bytes {
            break;
        }
        if std::fs::remove_dir_all(&dir).is_ok() {
            removed += 1;
            total -= size;
        }
    }
    removed
}

/// 타임라인 필름스트립과 마우스를 올렸을 때 보이는 작은 그림: step초마다 키프레임 하나를 144px 높이 JPG로.
/// 키프레임만 읽어서(-discard nokey) 파일 전체를 읽지 않는다. 4K60 HEVC(키프레임 1초)에서 파일의 11%만 읽고
/// 1분 영상에 1초쯤 걸린다(M6, 하드웨어 디코딩). 결과는 앱 캐시 폴더에 남겨 다음 실행에서 바로 쓴다.
/// 인코딩과 겹쳐도 방해가 적도록 낮은 우선순위·스레드 하나로 돌린다.
/// 만드는 중에는 그때까지 다 쓴 그림을 "thumbs-progress"로 알린다 (SD카드의 30분 원본은 20분 넘게 걸려서, 다 끝날 때까지 비워 두지 않게).
#[tauri::command]
async fn video_thumbs(app: AppHandle, path: String, step: f64) -> Result<Thumbs, String> {
    let root = thumbs_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        make_thumbs(&root, &path, step, THUMB_PROGRESS_EVERY, &mut |t| {
            let _ = app.emit("thumbs-progress", ThumbsProgress { path: path.clone(), set: t.clone() });
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Clone, Serialize)]
struct ThumbsProgress {
    path: String,
    /// 그때까지 만든 그림 (partial)
    set: Thumbs,
}

/// 만드는 중 알림 간격
const THUMB_PROGRESS_EVERY: std::time::Duration = std::time::Duration::from_millis(1500);

/// video_thumbs의 본체: root 아래 파일별 폴더에 만들거나, 이미 있으면 그대로 돌려준다.
/// progress: 만드는 중에 그때까지 다 쓴 그림 (every마다, 새 그림이 있을 때만)
fn make_thumbs(root: &std::path::Path, path: &str, step: f64, every: std::time::Duration, progress: &mut dyn FnMut(&Thumbs)) -> Result<Thumbs, String> {
    {
        let step = step.clamp(0.5, 600.0);
        let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
        let mtime = meta.modified().ok().and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
        let dir = root.join(thumb_key(path, meta.len(), mtime, step));
        let index = dir.join("index.json");
        if let Ok(text) = std::fs::read_to_string(&index) {
            if let Ok(t) = serde_json::from_str::<Thumbs>(&text) {
                // 마지막으로 쓴 때 (캐시 정리 기준)
                let _ = std::fs::File::options().append(true).open(&index).and_then(|f| f.set_modified(std::time::SystemTime::now()));
                return Ok(t);
            }
        }
        // 먼저 만든 그림(q_…, quick.json)은 남기고 예전에 만들다 만 차례 그림만 지운다
        clear_sequential_thumbs(&dir);
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let dir_s = dir.to_string_lossy().into_owned();
        let quick = read_quick(&dir);
        // 키프레임 간격이 step보다 촘촘하면 step마다 하나만 남긴다 (5% 여유: 키프레임 시각이 조금 어긋나도 건너뛰지 않게)
        let vf = format!(
            "select='isnan(prev_selected_t)+gte(t-prev_selected_t,{:.3})',scale=-2:{THUMB_HEIGHT},showinfo",
            step * 0.95
        );
        let mut cmd = ffmpeg_cmd();
        cmd.args(["-hide_banner", "-nostdin", "-y", "-threads", "1", "-hwaccel", "videotoolbox", "-discard", "nokey", "-skip_frame", "nokey", "-i", path])
            // atomic_writing: 임시 이름으로 쓰고 바꾼다 → 0001.jpg가 보이면 다 쓴 것 (만드는 중에 보여 줄 수 있게)
            .args(["-an", "-sn", "-dn", "-vf", &vf, "-fps_mode", "passthrough", "-q:v", "5", "-atomic_writing", "1", &format!("{dir_s}/%04d.jpg")])
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        #[cfg(unix)]
        unsafe {
            use std::os::unix::process::CommandExt;
            cmd.pre_exec(|| {
                libc::nice(10);
                Ok(())
            });
        }
        let mut child = cmd.spawn().map_err(|e| e.to_string())?;
        // 앱을 끄면 함께 끝나게 (30분 원본은 20분 넘게 걸려, 그대로 두면 앱이 꺼진 뒤에도 원본을 읽는다)
        spawn_reaper(std::process::id(), child.id(), &[]);
        let stderr = child.stderr.take().ok_or("stderr")?;
        let mut times: Vec<f64> = Vec::new();
        // 다 쓴 그림 수: 그림은 0001.jpg부터 차례로 생긴다
        let mut written = 0;
        let advance = |written: &mut usize, n: usize| {
            while *written < n && dir.join(format!("{:04}.jpg", *written + 1)).exists() {
                *written += 1;
            }
        };
        let mut sent = 0;
        let mut last_sent = std::time::Instant::now();
        let mut tail: std::collections::VecDeque<String> = std::collections::VecDeque::new();
        for line in lines_lossy(BufReader::new(stderr)) {
            if let Some(t) = parse_showinfo_times(&line).first() {
                times.push(*t);
            } else {
                if tail.len() == 3 {
                    tail.pop_front();
                }
                tail.push_back(line);
            }
            if last_sent.elapsed() >= every {
                advance(&mut written, times.len());
                if written > sent {
                    progress(&with_quick(&dir_s, &times[..written], &quick, step));
                    sent = written;
                }
                last_sent = std::time::Instant::now();
            }
        }
        let _ = child.wait();
        // 실제로 쓰인 그림 수만큼만 (중간에 실패했으면 앞부분만)
        advance(&mut written, times.len());
        times.truncate(written);
        if times.is_empty() {
            let _ = std::fs::remove_dir_all(&dir);
            let tail: String = tail.iter().rev().cloned().collect::<Vec<_>>().join(" / ");
            return Err(tr("error.frameRender", &[("error", &tail)]));
        }
        let t = Thumbs { dir: dir_s, times, ..Default::default() };
        std::fs::write(&index, serde_json::to_string(&t).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        // 다 만들었으니 먼저 만든 그림은 필요 없다
        if let Some(q) = quick {
            for f in q.files {
                let _ = std::fs::remove_file(dir.join(f));
            }
            let _ = std::fs::remove_file(dir.join("quick.json"));
        }
        Ok(t)
    }
}

/// 차례로 만든 그림(0001.jpg…)과 index.json만 지운다 (먼저 만든 q_… 그림은 남긴다)
fn clear_sequential_thumbs(dir: &std::path::Path) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let n = e.file_name().to_string_lossy().into_owned();
        if !n.starts_with("q_") && n != "quick.json" {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

fn read_quick(dir: &std::path::Path) -> Option<QuickThumbs> {
    let q: QuickThumbs = serde_json::from_str(&std::fs::read_to_string(dir.join("quick.json")).ok()?).ok()?;
    (!q.times.is_empty()).then_some(q)
}

/// 차례로 만든 앞부분(0001.jpg부터 times)에 먼저 만든 그림을 합친 만드는 중 결과 (시각 순서)
fn with_quick(dir: &str, seq: &[f64], quick: &Option<QuickThumbs>, step: f64) -> Thumbs {
    let seq_end = seq.last().map(|t| t + step);
    let Some(q) = quick else {
        return Thumbs { dir: dir.into(), times: seq.to_vec(), partial: true, covered: seq_end.map(|e| vec![(0.0, e)]).unwrap_or_default(), ..Default::default() };
    };
    let mut all: Vec<(f64, String)> = seq.iter().enumerate().map(|(i, t)| (*t, format!("{:04}.jpg", i + 1))).collect();
    // 차례 그림이 이미 지나간 곳의 먼저 만든 그림은 빼서 같은 자리에 둘이 겹치지 않게
    all.extend(q.times.iter().zip(&q.files).filter(|(t, _)| seq_end.map_or(true, |e| **t >= e)).map(|(t, f)| (*t, f.clone())));
    all.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut covered = q.covered.clone();
    if let Some(e) = seq_end {
        covered.push((0.0, e));
    }
    Thumbs {
        dir: dir.into(),
        times: all.iter().map(|a| a.0).collect(),
        files: Some(all.into_iter().map(|a| a.1).collect()),
        partial: true,
        covered: merge_ranges(covered),
    }
}

/// 겹치거나 맞닿은 구간을 합쳐 시작 순서로
fn merge_ranges(mut r: Vec<(f64, f64)>) -> Vec<(f64, f64)> {
    r.retain(|(a, b)| b > a);
    r.sort_by(|x, y| x.0.total_cmp(&y.0));
    let mut out: Vec<(f64, f64)> = Vec::new();
    for (a, b) in r {
        match out.last_mut() {
            Some(l) if a <= l.1 => l.1 = l.1.max(b),
            _ => out.push((a, b)),
        }
    }
    out
}

/// 먼저 만들 그림의 원본 시각들: 구간마다 길이에 비례해 나누되(구간마다 2장 이상, step보다 촘촘하지 않게), 모두 max장 안팎.
/// 칸 가운데를 고른다 (필름스트립 칸이 조각을 고르게 나누는 것과 같게)
fn quick_points(ranges: &[(f64, f64)], step: f64, max: usize) -> Vec<f64> {
    let r = merge_ranges(ranges.to_vec());
    let total: f64 = r.iter().map(|(a, b)| b - a).sum();
    if total <= 0.0 {
        return Vec::new();
    }
    let mut out = Vec::new();
    for (a, b) in r {
        let len = b - a;
        let by_share = ((max as f64) * len / total).round() as usize;
        let by_step = (len / step).ceil().max(1.0) as usize;
        let n = by_share.max(2).min(by_step);
        out.extend((0..n).map(|i| a + (i as f64 + 0.5) * len / n as f64));
    }
    out
}

/// 먼저 만들 그림 수 (파일 하나에). SD카드의 4K 원본에서 한 장에 0.6초쯤이라 25초 안팎
const QUICK_THUMBS_MAX: usize = 40;

/// 타임라인에서 쓰는 구간의 그림을 먼저: 원본을 처음부터 읽지 않고 고른 시각마다 바로 건너가 키프레임 하나씩 만든다.
/// SD카드의 30분 원본은 차례로 다 읽는 데 20분 넘게 걸려서, 쓰는 구간이 뒤쪽이면 그때까지 필름스트립이 비어 있었다.
/// 이미 다 만든 파일이면 그 결과를, 아니면 만드는 중 결과(partial)를 돌려준다. 나머지는 video_thumbs가 채운다
#[tauri::command]
async fn video_thumbs_quick(app: AppHandle, path: String, step: f64, ranges: Vec<(f64, f64)>) -> Result<Thumbs, String> {
    let root = thumbs_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        make_quick_thumbs(&root, &path, step, &ranges, QUICK_THUMBS_MAX, &mut |t| {
            let _ = app.emit("thumbs-progress", ThumbsProgress { path: path.clone(), set: t.clone() });
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// video_thumbs_quick의 본체. 이미 먼저 만든 시각(같은 이름 q_<ms>.jpg)은 건너뛴다
fn make_quick_thumbs(root: &std::path::Path, path: &str, step: f64, ranges: &[(f64, f64)], max: usize, progress: &mut dyn FnMut(&Thumbs)) -> Result<Thumbs, String> {
    let step = step.clamp(0.5, 600.0);
    let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let mtime = meta.modified().ok().and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    let dir = root.join(thumb_key(path, meta.len(), mtime, step));
    if let Ok(t) = std::fs::read_to_string(dir.join("index.json")).map_err(|e| e.to_string()).and_then(|x| serde_json::from_str::<Thumbs>(&x).map_err(|e| e.to_string())) {
        return Ok(t);
    }
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let dir_s = dir.to_string_lossy().into_owned();
    let mut q = read_quick(&dir).unwrap_or_default();
    let mut last_err = String::new();
    let mut made = 0;
    for at in quick_points(ranges, step, max) {
        let name = format!("q_{}.jpg", (at * 1000.0).round() as u64);
        if q.files.contains(&name) {
            continue;
        }
        let mut cmd = ffmpeg_cmd();
        cmd.args(["-hide_banner", "-nostdin", "-y", "-threads", "1", "-hwaccel", "videotoolbox", "-skip_frame", "nokey", "-discard", "nokey"])
            // 입력 앞의 -ss: 그 시각 앞 키프레임으로 바로 건너간다. -copyts: showinfo가 원본 시각을 그대로 알려 준다
            .args(["-ss", &format!("{at:.3}"), "-copyts", "-i", path])
            .args(["-an", "-sn", "-dn", "-frames:v", "1", "-vf", &format!("scale=-2:{THUMB_HEIGHT},showinfo"), "-q:v", "5"])
            .arg(dir.join(&name))
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        let child = cmd.spawn().map_err(|e| e.to_string())?;
        spawn_reaper(std::process::id(), child.id(), &[]);
        let out = child.wait_with_output().map_err(|e| e.to_string())?;
        let log = String::from_utf8_lossy(&out.stderr);
        let t = parse_showinfo_times(&log).first().copied();
        match t {
            Some(t) if out.status.success() && dir.join(&name).exists() => {
                // 다른 시각이 같은 키프레임에 닿았으면 하나만
                if q.times.iter().any(|x| (x - t).abs() < 1e-3) {
                    let _ = std::fs::remove_file(dir.join(&name));
                } else {
                    q.times.push(t);
                    q.files.push(name);
                    made += 1;
                }
            }
            _ => {
                let _ = std::fs::remove_file(dir.join(&name));
                last_err = log.lines().rev().take(2).collect::<Vec<_>>().join(" / ");
            }
        }
        if made > 0 && made % 4 == 0 {
            progress(&quick_set(&dir_s, &q, ranges));
        }
    }
    if q.times.is_empty() && !last_err.is_empty() {
        return Err(tr("error.frameRender", &[("error", &last_err)]));
    }
    q.covered = merge_ranges(q.covered.iter().copied().chain(ranges.iter().copied()).collect());
    let set = quick_set(&dir_s, &q, ranges);
    q.times = set.times.clone();
    q.files = set.files.clone().unwrap_or_default();
    std::fs::write(dir.join("quick.json"), serde_json::to_string(&q).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(set)
}

/// 먼저 만든 그림들을 시각 순서로 (만드는 중 결과)
fn quick_set(dir: &str, q: &QuickThumbs, ranges: &[(f64, f64)]) -> Thumbs {
    let mut all: Vec<(f64, String)> = q.times.iter().copied().zip(q.files.iter().cloned()).collect();
    all.sort_by(|a, b| a.0.total_cmp(&b.0));
    Thumbs {
        dir: dir.into(),
        times: all.iter().map(|a| a.0).collect(),
        files: Some(all.into_iter().map(|a| a.1).collect()),
        partial: true,
        covered: merge_ranges(q.covered.iter().copied().chain(ranges.iter().copied()).collect()),
    }
}

/// Finder나 `open` 명령으로 받은 파일 (macOS가 Apple Event로 보내 RunEvent::Opened로 온다).
/// 화면이 준비되기 전(앱을 켜며 받은 파일)은 모아 두었다가 startup_files로 넘기고, 그 뒤로는 바로 "open-files" 이벤트로 보낸다.
#[derive(Default)]
struct OpenedFiles(std::sync::Mutex<OpenedQueue>);

#[derive(Default)]
struct OpenedQueue {
    ready: bool,
    pending: Vec<String>,
}

impl OpenedQueue {
    /// 받은 파일: 화면이 준비됐으면 바로 보낼 목록을 돌려주고, 아니면 모아 둔다
    fn push(&mut self, paths: Vec<String>) -> Option<Vec<String>> {
        if paths.is_empty() {
            None
        } else if self.ready {
            Some(paths)
        } else {
            self.pending.extend(paths);
            None
        }
    }
    /// 화면이 준비됨: 그때까지 모은 파일을 꺼낸다
    fn take_ready(&mut self) -> Vec<String> {
        self.ready = true;
        std::mem::take(&mut self.pending)
    }
}

/// 실행 인자(예: `open -a Dadumi --args 파일.mp4`)와 앱을 켜며 받은 파일(`open 프로젝트.dadumi`, Finder에서 열기)
#[tauri::command]
fn startup_files(opened: State<'_, OpenedFiles>) -> Vec<String> {
    let mut files: Vec<String> = std::env::args().skip(1).filter(|a| !a.starts_with('-') && std::path::Path::new(a).is_file()).collect();
    for p in opened.0.lock_safe().take_ready() {
        if !files.contains(&p) {
            files.push(p);
        }
    }
    files
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // 가장 먼저: panic 기록과 실행 마커 (이후 어떤 단계에서 죽어도 남도록)
    if let Some(dir) = diag::default_dir() {
        diag::init(dir);
    }
    if let Ok(home) = std::env::var("HOME") {
        migrate_legacy_data(&std::path::Path::new(&home).join("Library"));
    }
    // 지난 실행에서 남은 분석용 임시 파일과 2-pass 로그 정리 (작업 폴더 안만)
    if let Ok(rd) = std::fs::read_dir(work_dir()) {
        for e in rd.flatten() {
            let _ = std::fs::remove_file(e.path());
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        // 새 릴리스 감지·설치 (tauri.conf.json plugins.updater: GitHub 최신 릴리스의 latest.json, 서명 공개 키)
        .plugin(tauri_plugin_updater::Builder::new().build())
        // 업데이트를 설치한 뒤 다시 실행
        .plugin(tauri_plugin_process::init())
        .manage(Running::default())
        .manage(Parts::default())
        .manage(AllowExit::default())
        .manage(QueueBusy::default())
        .manage(KeepAwake::default())
        .manage(proxy::ProxyJob::default())
        .manage(OpenedFiles::default())
        .manage(UpdateFound::default())
        .manage(mcp::McpHub::default())
        .setup(|app| {
            // 메뉴를 만들기 전에 언어부터 정한다 (설정 파일 → 없거나 "auto"면 macOS 언어)
            let h = app.handle();
            let pref = language_file(h).map(|p| i18n::read_pref(&p)).unwrap_or("auto");
            i18n::apply(pref);
            let menu = build_menu(h, pref)?;
            app.set_menu(menu)?;
            // AI 에이전트의 명령을 받는 소켓 (mcp.rs)
            mcp::serve(h.clone());
            // 썸네일 캐시 정리 (오래됐거나 한도를 넘은 것)
            if let Ok(root) = thumbs_root(h) {
                std::thread::spawn(move || prune_cache(&root, THUMB_CACHE_MAX, THUMB_MAX_AGE, std::time::SystemTime::now()));
            }
            if let Ok(root) = proxy::proxies_root(h) {
                std::thread::spawn(move || prune_cache(&root, proxy::PROXY_CACHE_MAX, proxy::PROXY_MAX_AGE, std::time::SystemTime::now()));
            }
            Ok(())
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if id == "dadumi-quit" {
                if has_running(app) {
                    let _ = app.emit("exit-requested", ());
                } else {
                    app.exit(0);
                }
            } else if let Some(pref) = id.strip_prefix(LANG_MENU_PREFIX) {
                // 언어 메뉴: 화면의 언어 선택과 같은 길
                if let Err(e) = set_language(app.clone(), pref.to_string()) {
                    eprintln!("set_language: {e}");
                }
            } else if let Some(cmd) = id.strip_prefix("dadumi-") {
                // 프로젝트/편집 명령은 화면에서 처리
                let _ = app.emit("menu-command", cmd.to_string());
            }
        })
        .on_window_event(|window, event| {
            // 인코딩 중 창을 닫으려 하면 막고 화면에 확인을 요청한다
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                if has_running(app) && !app.state::<AllowExit>().0.load(std::sync::atomic::Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = app.emit("exit-requested", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            probe, tool_info, startup_files, smoke_dir, smoke_scenario, smoke_log, render, run_ffmpeg, cancel_render, temp_dir, file_size,
            remove_temp_file, remove_part, quit_now, measure_speed, write_temp_text, write_speed, free_space, read_speed, audio_peaks,
            audio_loudness, set_busy, read_project_file, write_project_file,
            save_current_project, load_current_project, paths_exist, default_output_dir, ensure_dir, reveal_in_finder, open_privacy_settings, analyze_color, render_frame, video_thumbs, video_thumbs_quick, proxy::video_proxy, system_info, self_check, save_queue, load_queue, get_language, set_language, set_update_available,
            mcp::mcp_ready, mcp::mcp_reply, diag::log_event, diag::crash_notice, export_diagnostics
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| match event {
            // Cmd+Q 등: 인코딩 중이면 종료를 막고 확인을 요청
            tauri::RunEvent::ExitRequested { api, .. } => {
                if has_running(app) && !app.state::<AllowExit>().0.load(std::sync::atomic::Ordering::SeqCst) {
                    api.prevent_exit();
                    let _ = app.emit("exit-requested", ());
                }
            }
            // 어떤 경로로든 종료되면 ffmpeg와 임시 출력 정리
            tauri::RunEvent::Exit => {
                kill_all_and_cleanup(app);
                mcp::cleanup();
                diag::clean_exit();
            }
            // Finder에서 열기·`open 파일` (프로젝트 파일, 영상·음악)
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Opened { urls } => {
                let paths = urls.iter().filter_map(|u| u.to_file_path().ok()).map(|p| p.to_string_lossy().into_owned()).collect();
                if let Some(now) = app.state::<OpenedFiles>().0.lock_safe().push(paths) {
                    let _ = app.emit("open-files", now);
                }
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::OpenedQueue;

    #[test]
    fn opened_files_wait_until_screen_ready() {
        let mut q = OpenedQueue::default();
        // 화면 준비 전에 받은 파일은 모아 둔다 (같은 실행에서 여러 번 와도)
        assert_eq!(q.push(vec!["/a.dadumi".into()]), None);
        assert_eq!(q.push(vec!["/b.mp4".into()]), None);
        assert_eq!(q.take_ready(), vec!["/a.dadumi".to_string(), "/b.mp4".to_string()]);
        // 준비된 뒤로는 바로 보낸다
        assert_eq!(q.push(vec!["/c.mp4".into()]), Some(vec!["/c.mp4".to_string()]));
        assert_eq!(q.push(vec![]), None);
        assert!(q.take_ready().is_empty());
    }

    /// 릴리스 빌드가 panic = "abort"면 wry가 잡으려던 WebKit 예외("This task has already been stopped")가
    /// 앱을 죽인다 (Cargo.toml [profile.release]의 설명 참고). 테스트는 항상 unwind로 돌므로 설정 자체를 검사한다.
    #[test]
    fn release_profile_keeps_unwinding() {
        let toml = include_str!("../Cargo.toml");
        let release = toml.split("[profile.release]").nth(1).expect("[profile.release] 없음");
        let release = release.split("\n[").next().unwrap();
        let abort = release
            .lines()
            .map(|l| l.split('#').next().unwrap().replace(' ', ""))
            .any(|l| l == "panic=\"abort\"");
        assert!(!abort, "[profile.release]에 panic = \"abort\"를 넣지 마세요");
    }

    #[test]
    fn unmounted_volume_names_the_missing_drive() {
        assert_eq!(super::unmounted_volume("/Volumes/dadumi-없는-드라이브/out"), Some("dadumi-없는-드라이브".to_string()));
        assert_eq!(super::unmounted_volume("/Users/x/Movies/Dadumi"), None);
        assert_eq!(super::unmounted_volume("/Volumes/"), None);
        // 시동 디스크는 /Volumes 아래에 항상 있다
        let boot = std::fs::read_dir("/Volumes").unwrap().flatten().next().map(|e| e.file_name().to_string_lossy().into_owned());
        if let Some(b) = boot {
            assert_eq!(super::unmounted_volume(&format!("/Volumes/{b}/x")), None);
        }
    }

    #[test]
    fn file_present_checks_files_only() {
        let d = std::env::temp_dir().join(format!("dadumi-fp-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let f = d.join("a.mp4");
        std::fs::write(&f, b"x").unwrap();
        assert!(super::file_present(&f));
        assert!(!super::file_present(&d)); // 폴더는 파일이 아님
        assert!(!super::file_present(&d.join("없음.mp4")));
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn write_speed_measures_and_leaves_no_file() {
        let d = std::env::temp_dir().join(format!("dadumi-ws-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let mbps = measure_write(&d).unwrap();
        assert!(mbps > 1.0, "{mbps}");
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 0);
        assert!(measure_write(&d.join("없음")).is_err());
        std::fs::remove_dir(&d).unwrap();
    }

    #[test]
    fn write_probe_leaves_no_file() {
        let d = std::env::temp_dir().join(format!("dadumi-oc-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("사용자 파일.mp4"), b"x").unwrap();
        write_probe(&d).unwrap();
        assert!(write_probe(&d.join("없음")).is_err());
        let left: Vec<_> = std::fs::read_dir(&d).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(left, vec![std::ffi::OsString::from("사용자 파일.mp4")]);
        std::fs::remove_dir_all(&d).unwrap();
    }

    /// 네트워크 볼륨에서: DADUMI_TEST_WRITE_DIR=<NAS 폴더> cargo test write_speed_on_dir (없으면 건너뜀)
    #[test]
    fn write_speed_on_dir() {
        let Ok(d) = std::env::var("DADUMI_TEST_WRITE_DIR") else { return };
        let d = std::path::PathBuf::from(d);
        let before = std::fs::read_dir(&d).unwrap().count();
        let mbps = measure_write(&d).unwrap();
        eprintln!("write {mbps:.0} MB/s");
        assert!(mbps > 1.0);
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), before);
    }

    #[test]
    fn test_dir_cleanup_removes_smb_leftovers() {
        let base = std::env::temp_dir().join(format!("dadumi-clean-{}", std::process::id()));
        let sub = base.join(".dadumi-speedtest-1");
        std::fs::create_dir_all(&sub).unwrap();
        // SMB가 남길 수 있는 것들을 흉내 낸다
        for f in ["t", "._t", ".smbdeleteAAA42b0004", "._.smbdeleteAAA42b0004"] {
            std::fs::write(sub.join(f), b"x").unwrap();
        }
        let sidecar = base.join("._.dadumi-speedtest-1");
        std::fs::write(&sidecar, b"x").unwrap();
        std::fs::write(base.join("사용자 파일.mp4"), b"x").unwrap();
        assert!(clean_test_dir(&sub, &sidecar, 3));
        let left: Vec<_> = std::fs::read_dir(&base).unwrap().flatten().map(|e| e.file_name().into_string().unwrap()).collect();
        assert_eq!(left, vec!["사용자 파일.mp4".to_string()]); // 시험 폴더 밖의 파일은 그대로
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn flush_to_disk_works_on_local_file() {
        let p = std::env::temp_dir().join(format!("dadumi-flush-{}", std::process::id()));
        let f = std::fs::File::create(&p).unwrap();
        flush_to_disk(&f).unwrap();
        drop(f);
        std::fs::remove_file(&p).unwrap();
    }

    use super::*;

    #[test]
    fn reads_integrated_loudness_from_summary() {
        let log = "[Parsed_ebur128_0 @ 0x1] Summary:\n\n  Integrated loudness:\n    I:         -15.8 LUFS\n    Threshold: -25.8 LUFS\n";
        assert_eq!(parse_integrated_lufs(log), Some(-15.8));
        assert_eq!(parse_integrated_lufs("no summary"), None);
    }

    #[test]
    fn loudness_level_is_db_scaled() {
        assert_eq!(loudness_level(0.0), 0);
        assert_eq!(loudness_level(1.0), 255);
        assert_eq!(loudness_level(0.001), 0); // -60dB
        assert!((120..=135).contains(&loudness_level(0.063))); // 약 -24dB → 절반쯤
    }

    #[test]
    fn vmaf_score_parse() {
        assert_eq!(parse_vmaf_score("[Parsed_libvmaf_3 @ 0x1] VMAF score: 99.525191\n"), Some(99.525191));
        assert_eq!(parse_vmaf_score("no score"), None);
        assert_eq!(tail(b"a\n\nb\nc\nd\n"), "b\nc\nd");
    }

    #[test]
    fn app_id_matches_config() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["identifier"], APP_ID);
    }

    #[test]
    fn migrates_legacy_data_once() {
        let lib = std::env::temp_dir().join(format!("dadumi-migrate-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&lib);
        let old_support = lib.join("Application Support").join(LEGACY_ID);
        let old_web = lib.join("WebKit").join(LEGACY_ID).join("WebsiteData");
        std::fs::create_dir_all(&old_support).unwrap();
        std::fs::create_dir_all(&old_web).unwrap();
        std::fs::write(old_support.join("queue.json"), "[1]").unwrap();
        std::fs::write(old_support.join("current-project.minicut"), "{}").unwrap();
        std::fs::write(old_web.join("ls.db"), "x").unwrap();
        migrate_legacy_data(&lib);
        let new_support = lib.join("Application Support").join(APP_ID);
        assert_eq!(std::fs::read_to_string(new_support.join("queue.json")).unwrap(), "[1]");
        assert!(new_support.join("current-project.dadumi").is_file());
        assert!(!new_support.join("current-project.minicut").exists());
        assert!(lib.join("WebKit").join(APP_ID).join("WebsiteData/ls.db").is_file());
        assert!(old_support.join("queue.json").is_file()); // 원래 폴더는 그대로
        // 새 폴더가 이미 있으면 덮어쓰지 않는다
        std::fs::write(new_support.join("queue.json"), "[2]").unwrap();
        std::fs::write(old_support.join("queue.json"), "[3]").unwrap();
        migrate_legacy_data(&lib);
        assert_eq!(std::fs::read_to_string(new_support.join("queue.json")).unwrap(), "[2]");
        let _ = std::fs::remove_dir_all(&lib);
    }

    #[test]
    fn project_files_only() {
        assert!(project_path_ok("/a/old.minicut").is_ok());
        assert!(project_path_ok("/a/b.dadumi").is_ok());
        assert!(project_path_ok("/etc/hosts").is_err());
        assert!(project_path_ok(".dadumi").is_err());
        assert!(write_project_file("/tmp/x.txt".into(), "{}".into()).is_err());
        let dir = std::env::temp_dir().join("dadumi-test");
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("t.dadumi").to_string_lossy().into_owned();
        write_project_file(p.clone(), "{\"a\":1}".into()).unwrap();
        assert_eq!(read_project_file(p.clone()).unwrap(), "{\"a\":1}");
        assert_eq!(paths_exist(vec![p, "/nonexistent/x.mp4".into()]), vec![true, false]);
    }

    #[test]
    fn ensure_dir_limits_location() {
        assert!(ensure_dir("/etc/dadumi".into()).is_err());
        assert!(ensure_dir("/System/x".into()).is_err());
        let p = std::env::temp_dir().join("dadumi-test/out/a/b");
        // macOS temp_dir은 /var/folders/... 이므로 /private/tmp 아래로 시험
        let q = format!("/private/tmp/dadumi-ensure-{}", std::process::id());
        ensure_dir(format!("{q}/x/y")).unwrap();
        assert!(std::path::Path::new(&format!("{q}/x/y")).is_dir());
        let _ = std::fs::remove_dir_all(&q);
        let _ = p;
    }

    #[test]
    fn parses_signalstats_output() {
        let t = "[Parsed_metadata_4 @ 0x1] frame:0    pts:0\n[Parsed_metadata_4 @ 0x1] lavfi.signalstats.YMIN=16\n\
                 [Parsed_metadata_4 @ 0x1] lavfi.signalstats.YLOW=51\n[Parsed_metadata_4 @ 0x1] lavfi.signalstats.YAVG=122.4\n\
                 [Parsed_metadata_4 @ 0x1] lavfi.signalstats.YHIGH=204\n[Parsed_metadata_4 @ 0x1] lavfi.signalstats.SATAVG=21.5\n";
        let s = parse_signalstats(t).unwrap();
        assert!((s.lo - 51.0 / 255.0).abs() < 1e-9 && (s.hi - 204.0 / 255.0).abs() < 1e-9);
        assert!((s.avg - 122.4 / 255.0).abs() < 1e-9 && (s.sat - 21.5).abs() < 1e-9);
        assert_eq!(s.sky, None);
        assert_eq!(parse_signalstats("no stats"), None);
        // 두 묶음: 전체 → 위쪽 1/3 (맑은 하늘)
        let t2 = format!(
            "{t}[Parsed_metadata_7 @ 0x2] lavfi.signalstats.YAVG=144\n[Parsed_metadata_7 @ 0x2] lavfi.signalstats.UAVG=162.7\n\
             [Parsed_metadata_7 @ 0x2] lavfi.signalstats.VAVG=94.4\n[Parsed_metadata_7 @ 0x2] lavfi.signalstats.YLOW=1\n"
        );
        let s2 = parse_signalstats(&t2).unwrap();
        assert!((s2.lo - 51.0 / 255.0).abs() < 1e-9, "전체 통계는 첫 묶음에서");
        assert_eq!(s2.sky, Some(1.0));
    }

    #[test]
    fn steady_rate_skips_warmup() {
        // 처음 1초는 준비(0.2초분만 처리), 그 뒤 초당 2초씩
        let v = [(0.5, 0.0), (1.0, 0.2), (1.5, 1.2), (2.0, 2.2), (2.5, 3.2)];
        assert!((steady_rate(&v, 1.0).unwrap() - 2.0).abs() < 1e-9);
        assert_eq!(steady_rate(&[], 1.0), None);
    }

    #[test]
    fn faststart_fallback_replaces_moov_size() {
        let a: Vec<String> = ["-i", "x", "-t", "5", "-moov_size", "65536", "-f", "mp4", "o.part"].iter().map(|s| s.to_string()).collect();
        let b = faststart_fallback(&a).unwrap();
        assert_eq!(b, ["-i", "x", "-t", "5", "-movflags", "+faststart", "-f", "mp4", "o.part"]);
        assert_eq!(faststart_fallback(&b), None);
    }

    #[test]
    fn overlap_rate_counts_only_time_running_together() {
        // A는 2초에 끝, B는 혼자 남아 4초까지 → 함께 돈 1~2초 구간만: A 1.0 + B 0.5 = 1.5배속
        let a = vec![(1.0, 1.0), (1.5, 1.5), (2.0, 2.0)];
        let b = vec![(1.0, 0.5), (1.5, 0.75), (2.0, 1.0), (3.0, 3.0), (4.0, 5.0)];
        assert!((overlap_rate(&[a, b], 1.0).unwrap() - 1.5).abs() < 1e-9);
    }

    #[test]
    fn sky_score_from_top_third() {
        assert_eq!(sky_score(144.0, 162.7, 94.4), 1.0); // 맑은 하늘
        assert!((sky_score(119.5, 136.6, 118.4) - 0.364).abs() < 0.01); // 옅은 하늘
        assert_eq!(sky_score(138.8, 120.7, 133.7), 0.0); // 하늘 없음(따뜻한 색)
        assert_eq!(sky_score(60.0, 160.0, 90.0), 0.0); // 어두우면 하늘로 보지 않음
    }

    #[test]
    fn part_path_validation() {
        assert_eq!(final_of_part("/a/b.mp4.part").as_deref(), Some("/a/b.mp4"));
        assert_eq!(final_of_part("/a/b.mp4"), None);
        assert_eq!(final_of_part(".part"), None);
    }

    #[test]
    fn part_sidecar_is_removed_but_nothing_else() {
        let dir = std::env::temp_dir().join("dadumi-test-sidecar");
        let _ = std::fs::create_dir_all(&dir);
        let part = dir.join("x.mp4.part");
        let side = dir.join("._x.mp4.part");
        let other = dir.join("._x.mp4");
        for f in [&side, &other] {
            std::fs::write(f, b"x").unwrap();
        }
        remove_part_sidecar(&part.to_string_lossy());
        assert!(!side.exists(), "._x.mp4.part가 남음");
        assert!(other.exists(), "최종 파일의 짝은 지우면 안 됨");
        remove_part_sidecar(&dir.join("x.mp4").to_string_lossy()); // .part가 아니면 아무것도 안 함
        assert!(other.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn remove_part_refuses_non_part_files() {
        assert!(remove_part("/etc/hosts".into()).is_err());
        let dir = std::env::temp_dir().join("dadumi-test");
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("x.mp4.part");
        std::fs::write(&p, b"x").unwrap();
        remove_part(p.to_string_lossy().into_owned()).unwrap();
        assert!(!p.exists());
        // 없는 파일은 조용히 통과
        remove_part(p.to_string_lossy().into_owned()).unwrap();
    }

    #[test]
    fn reaper_kills_child_and_removes_part_when_parent_dies() {
        let dir = std::env::temp_dir().join("dadumi-test");
        std::fs::create_dir_all(&dir).unwrap();
        let part = dir.join("reaper.mp4.part");
        // 나눠 인코딩은 ffmpeg 하나가 조각 여러 개를 쓴다: 모두 지워져야 한다 (이름에 빈칸이 있어도)
        let part2 = dir.join("reaper 2.mp4.part");
        let side = dir.join("._reaper.mp4.part");
        for f in [&part, &part2, &side] {
            std::fs::write(f, b"x").unwrap();
        }
        // 가짜 "앱": 1초 뒤 사라짐. 가짜 "ffmpeg": 오래 실행
        let mut parent = Command::new("sleep").arg("1").spawn().unwrap();
        let mut child = Command::new("sleep").arg("60").spawn().unwrap();
        spawn_reaper(parent.id(), child.id(), &[&part.to_string_lossy(), &part2.to_string_lossy()]);
        parent.wait().unwrap();
        let t = std::time::Instant::now();
        let st = child.wait().unwrap(); // 감시 프로세스가 죽여야 끝난다
        assert!(t.elapsed().as_secs() < 5, "ffmpeg 역할 프로세스가 종료되지 않음");
        assert!(!st.success());
        std::thread::sleep(std::time::Duration::from_millis(300));
        assert!(!part.exists(), ".part가 지워지지 않음");
        assert!(!part2.exists(), "두 번째 조각이 지워지지 않음");
        assert!(!side.exists(), "._ 짝 파일이 지워지지 않음");
    }

    #[test]
    fn keep_awake_holds_one_activity_while_busy() {
        let k = KeepAwake::default();
        assert!(!k.active());
        k.set(true);
        k.set(true); // 두 번 켜도 하나만
        assert!(k.active());
        // 이 프로세스의 잠자기 막기 등록이 pmset에 보이는지
        let me = format!("pid {}(", std::process::id());
        let has = || {
            let out = std::process::Command::new("pmset").args(["-g", "assertions"]).output().unwrap();
            String::from_utf8_lossy(&out.stdout).lines().any(|l| l.contains(&me) && l.contains("PreventUserIdleSystemSleep") && l.contains("Dadumi: encoding video"))
        };
        if cfg!(target_os = "macos") {
            assert!(has(), "잠자기 막기 등록이 보이지 않음");
        }
        k.set(false);
        assert!(!k.active());
        if cfg!(target_os = "macos") {
            assert!(!has(), "끈 뒤에도 잠자기 막기가 남음");
        }
    }

    #[test]
    fn stage_parts_maps_fragments_to_runs() {
        let st = |runs: usize, temps: &[&str]| ParallelStage {
            runs: vec![vec![]; runs],
            durations: vec![1.0; runs],
            temps: temps.iter().map(|s| s.to_string()).collect(),
            list_file: String::new(),
            list: String::new(),
        };
        // ffmpeg 하나가 조각 둘을 쓴다 → 그 실행에 둘 다
        assert_eq!(stage_parts(&st(1, &["a", "b"])).unwrap(), vec![vec!["a".to_string(), "b".to_string()]]);
        // 예전 형태: 실행마다 조각 하나
        assert_eq!(stage_parts(&st(2, &["a", "b"])).unwrap(), vec![vec!["a".to_string()], vec!["b".to_string()]]);
        assert!(stage_parts(&st(2, &["a", "b", "c"])).is_err());
        // render가 받아들이는 모양 (나눠 인코딩이 ffmpeg 하나로 바뀐 뒤에도 거부하지 않아야 한다)
        assert!(stage_ok(&st(1, &["a", "b"])));
        assert!(stage_ok(&st(1, &["a", "b", "c"])));
        assert!(stage_ok(&st(2, &["a", "b"])));
        assert!(!stage_ok(&st(2, &["a", "b", "c"])));
        assert!(!stage_ok(&st(1, &[])));
    }

    #[test]
    fn reaper_leaves_child_alone_while_parent_alive() {
        let mut child = Command::new("sleep").arg("1.5").spawn().unwrap();
        spawn_reaper(std::process::id(), child.id(), &[]);
        let st = child.wait().unwrap();
        assert!(st.success()); // 부모(테스트)가 살아 있으면 정상 종료까지 둔다
    }

    #[test]
    fn showinfo_times_are_read_in_order() {
        let log = "[Parsed_showinfo_2 @ 0x1] config in time_base: 1/15360\n\
[Parsed_showinfo_2 @ 0x1] n:   0 pts:      0 pts_time:0       duration:256\n\
[Parsed_showinfo_2 @ 0x1] color_range:tv\n\
[Parsed_showinfo_2 @ 0x1] n:   1 pts:  30720 pts_time:2.0167  duration:256\n\
frame=    2 fps=0.0";
        assert_eq!(parse_showinfo_times(log), vec![0.0, 2.0167]);
    }

    #[test]
    fn thumb_key_changes_with_the_file() {
        let a = thumb_key("/a.mp4", 10, 5, 2.0);
        assert_eq!(a, thumb_key("/a.mp4", 10, 5, 2.0));
        assert_ne!(a, thumb_key("/a.mp4", 11, 5, 2.0));
        assert_ne!(a, thumb_key("/a.mp4", 10, 6, 2.0));
        assert_ne!(a, thumb_key("/a.mp4", 10, 5, 4.0));
    }

    #[test]
    fn prune_cache_drops_old_partial_and_oversize() {
        use std::time::{Duration, SystemTime};
        let root = std::env::temp_dir().join(format!("dadumi-thumbs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let mk = |name: &str, bytes: usize, done: bool| {
            let d = root.join(name);
            std::fs::create_dir_all(&d).unwrap();
            std::fs::write(d.join("0001.jpg"), vec![0u8; bytes]).unwrap();
            if done {
                std::fs::write(d.join("index.json"), "{}").unwrap();
            }
        };
        mk("old", 10, true);
        mk("partial", 10, false);
        mk("a", 600, true);
        mk("b", 600, true);
        let now = SystemTime::now();
        let ago = |s: u64| now - Duration::from_secs(s);
        let touch = |p: std::path::PathBuf, t: SystemTime| std::fs::File::options().append(true).open(p).unwrap().set_modified(t).unwrap();
        touch(root.join("old/index.json"), ago(100 * 24 * 3600));
        touch(root.join("a/index.json"), ago(3600));
        touch(root.join("b/index.json"), ago(60));
        // 다 못 만든 폴더는 폴더 시각으로 본다: 이틀 전
        std::fs::File::open(root.join("partial")).unwrap().set_modified(ago(2 * 24 * 3600)).unwrap();
        // 한도 1000바이트: old·partial은 나이로, a(더 오래 안 씀)는 크기로 지워지고 b만 남는다
        assert_eq!(prune_cache(&root, 1000, 60 * 24 * 3600, now), 3);
        let left: Vec<_> = std::fs::read_dir(&root).unwrap().flatten().map(|e| e.file_name().into_string().unwrap()).collect();
        assert_eq!(left, vec!["b".to_string()]);
        std::fs::remove_dir_all(&root).unwrap();
    }

    /// 실제 ffmpeg로 작은 영상의 썸네일을 만들고, 두 번째는 캐시에서 바로 돌려주는지
    #[test]
    fn make_thumbs_writes_keyframes_once() {
        let base = std::env::temp_dir().join(format!("dadumi-mkthumbs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        let src = base.join("in.mp4");
        let st = ffmpeg_cmd()
            .args(["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=6"])
            .args(["-c:v", "libx264", "-g", "15", "-pix_fmt", "yuv420p"])
            .arg(&src)
            .status()
            .unwrap();
        assert!(st.success());
        let root = base.join("thumbs");
        // 만드는 중 알림: 그때까지 다 쓴 그림만, 앞부분이 늘어나는 순서로
        let mut seen: Vec<Vec<f64>> = Vec::new();
        let t = make_thumbs(&root, src.to_str().unwrap(), 1.0, std::time::Duration::ZERO, &mut |p| {
            assert!(std::path::Path::new(&p.dir).join(format!("{:04}.jpg", p.times.len())).exists());
            seen.push(p.times.clone());
        })
        .unwrap();
        assert!(!seen.is_empty());
        assert!(seen.windows(2).all(|w| w[0].len() < w[1].len()), "{seen:?}");
        assert!(seen.iter().all(|p| t.times.starts_with(p)), "{seen:?}");
        // 임시 이름(atomic_writing)으로 쓴 파일이 남지 않는다
        let names: Vec<String> = std::fs::read_dir(&t.dir).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
        assert!(names.iter().all(|n| n.ends_with(".jpg") || n == "index.json"), "{names:?}");
        // 키프레임 0.5초마다 → 1초마다 하나: 0,1,2,3,4,5
        assert_eq!(t.times.len(), 6, "{:?}", t.times);
        assert!(t.times.windows(2).all(|w| (w[1] - w[0] - 1.0).abs() < 0.05), "{:?}", t.times);
        assert!(std::path::Path::new(&t.dir).join("0006.jpg").exists());
        assert!(!std::path::Path::new(&t.dir).join("0007.jpg").exists());
        let again = make_thumbs(&root, src.to_str().unwrap(), 1.0, std::time::Duration::ZERO, &mut |_| panic!("캐시가 있으면 알리지 않는다")).unwrap();
        assert_eq!(again, t);
        assert!(make_thumbs(&root, base.join("없음.mp4").to_str().unwrap(), 1.0, std::time::Duration::ZERO, &mut |_| ()).is_err());
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn merge_ranges_joins_overlaps_in_order() {
        assert_eq!(merge_ranges(vec![(10.0, 20.0), (0.0, 5.0), (18.0, 30.0), (5.0, 6.0), (40.0, 40.0)]), vec![(0.0, 6.0), (10.0, 30.0)]);
    }

    #[test]
    fn quick_points_share_by_length() {
        // 80초 + 20초, 10장: 8장·2장, 칸 가운데
        let p = quick_points(&[(100.0, 180.0), (500.0, 520.0)], 2.0, 10);
        assert_eq!(p.len(), 10);
        assert!((p[0] - 105.0).abs() < 1e-9 && (p[7] - 175.0).abs() < 1e-9, "{p:?}");
        assert!((p[8] - 505.0).abs() < 1e-9 && (p[9] - 515.0).abs() < 1e-9, "{p:?}");
        // 짧은 구간도 2장, 단 step보다 촘촘하지 않게
        assert_eq!(quick_points(&[(0.0, 1000.0), (2000.0, 2010.0)], 2.0, 10).len(), 12);
        assert_eq!(quick_points(&[(0.0, 3.0)], 2.0, 40).len(), 2);
        assert!(quick_points(&[], 2.0, 40).is_empty());
    }

    #[test]
    fn with_quick_merges_without_overlap() {
        let q = Some(QuickThumbs { times: vec![1.0, 9.0, 30.0], files: vec!["q_1000.jpg".into(), "q_9000.jpg".into(), "q_30000.jpg".into()], covered: vec![(0.0, 10.0), (28.0, 32.0)] });
        // 차례 그림이 0~4초까지: 그 안의 먼저 만든 그림(1초)은 빠진다
        let t = with_quick("/d", &[0.0, 2.0, 4.0], &q, 2.0);
        assert_eq!(t.times, vec![0.0, 2.0, 4.0, 9.0, 30.0]);
        assert_eq!(t.files.unwrap(), vec!["0001.jpg", "0002.jpg", "0003.jpg", "q_9000.jpg", "q_30000.jpg"]);
        assert!(t.partial);
        assert_eq!(t.covered, vec![(0.0, 10.0), (28.0, 32.0)]);
        // 먼저 만든 그림이 없으면 차례 그림 이름 그대로 (files 없음)
        let t = with_quick("/d", &[0.0, 2.0], &None, 2.0);
        assert_eq!(t.files, None);
        assert_eq!(t.covered, vec![(0.0, 4.0)]);
    }

    /// 실제 ffmpeg로: 쓰는 구간만 먼저 건너가 만들고, 다시 부르면 이미 만든 시각은 건너뛰고,
    /// 차례로 다 만들면 먼저 만든 그림을 치운다
    #[test]
    fn quick_thumbs_jump_to_used_ranges_first() {
        let base = std::env::temp_dir().join(format!("dadumi-quickthumbs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        let src = base.join("in.mp4");
        let st = ffmpeg_cmd()
            .args(["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=20"])
            .args(["-c:v", "libx264", "-g", "15", "-pix_fmt", "yuv420p"])
            .arg(&src)
            .status()
            .unwrap();
        assert!(st.success());
        let root = base.join("thumbs");
        let path = src.to_str().unwrap();
        let mut calls = 0;
        let q = make_quick_thumbs(&root, path, 1.0, &[(12.0, 16.0)], 4, &mut |_| calls += 1).unwrap();
        assert!(q.partial);
        assert_eq!(q.covered, vec![(12.0, 16.0)]);
        // 12~16초 4장: 칸 가운데 12.5·13.5·14.5·15.5 → 그 앞 키프레임(0.5초마다)
        assert_eq!(q.times.len(), 4, "{:?}", q.times);
        assert!(q.times.iter().all(|t| (12.0..16.0).contains(t)), "{:?}", q.times);
        let files = q.files.clone().unwrap();
        assert!(files.iter().all(|f| f.starts_with("q_") && std::path::Path::new(&q.dir).join(f).exists()), "{files:?}");
        // 앞부분 차례 그림 파일은 아직 없다
        assert!(!std::path::Path::new(&q.dir).join("0001.jpg").exists());
        // 같은 구간을 다시: 새로 만들지 않고 같은 결과
        let again = make_quick_thumbs(&root, path, 1.0, &[(12.0, 16.0)], 4, &mut |_| panic!("다시 만들지 않는다")).unwrap();
        assert_eq!(again.times, q.times);
        // 차례로 다 만들기: 만드는 중 알림에 먼저 만든 그림이 섞이고, 끝나면 치운다
        let mut mixed = false;
        let full = make_thumbs(&root, path, 1.0, std::time::Duration::ZERO, &mut |p| {
            if let Some(f) = &p.files {
                mixed |= f.iter().any(|n| n.starts_with("q_"));
                assert!(f.iter().all(|n| std::path::Path::new(&p.dir).join(n).exists()));
            }
            assert!(p.times.windows(2).all(|w| w[0] <= w[1]), "{:?}", p.times);
        })
        .unwrap();
        assert!(mixed);
        assert!(!full.partial && full.files.is_none());
        // 1초마다 하나 안팎 (x264가 장면 전환에 넣는 키프레임 때문에 정확히 20장은 아닐 수 있다)
        assert!(full.times.len() >= 18 && full.times.windows(2).all(|w| w[1] > w[0]), "{:?}", full.times);
        let names: Vec<String> = std::fs::read_dir(&full.dir).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
        assert!(names.iter().all(|n| !n.starts_with("q_") && n != "quick.json"), "{names:?}");
        // 다 만든 뒤에는 먼저 만들기도 다 만든 결과를 그대로
        assert_eq!(make_quick_thumbs(&root, path, 1.0, &[(0.0, 5.0)], 4, &mut |_| ()).unwrap(), full);
        std::fs::remove_dir_all(&base).unwrap();
    }
}
