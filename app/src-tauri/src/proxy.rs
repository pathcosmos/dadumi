//! 미리보기용 사본(프록시): 편집 화면에서만 쓰는 작은 영상. 앱 캐시에 자동으로 만들고 사용자가 관리할 것은 없다.
//!
//! - 끄는 동안 원본 위에 겹쳐 보여 준다: 4K60 HEVC(키프레임 1초) 원본은 정확한 이동이 56ms, 사본은 1~3ms (M6, AVPlayer).
//!   멈추거나 재생하면 원본을 그대로 보여 주므로 화질은 그대로다.
//! - WebKit이 열지 못하는 파일(mkv·mts·avi 등)은 사본으로 재생한다.
//!
//! 형식: HEVC 540p(긴 변 960), 3Mbps, 키프레임 0.25초마다, 원본 fps·소리(AAC)·회전·색 정보 유지(10bit는 Main10).
//! 1시간에 1.4GB 안팎. 하드웨어로 디코딩·축소·인코딩해서 CPU는 거의 안 쓰고 4K60 원본의 3배속쯤 (30초 → 9초).
//! 큐가 인코딩하거나 다른 ffmpeg 작업(분석, 기기 측정)이 도는 동안은 멈춰 두었다가 끝나면 이어서 만든다.

use super::{bin, ffmpeg_cmd, free_bytes, prune_cache, spawn_reaper, QueueBusy, Running};
use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager};

/// 만드는 방식이 바뀌면 올린다 (예전 사본은 쓰지 않고 캐시 정리로 사라진다)
const PROXY_VERSION: u32 = 1;
/// 긴 변 / 짧은 변 최대 (px)
const PROXY_LONG: f64 = 960.0;
const PROXY_SHORT: f64 = 540.0;
const PROXY_VIDEO_BPS: f64 = 3_000_000.0;
const PROXY_AUDIO_BPS: f64 = 128_000.0;
/// 사본 캐시 한도: 넘으면 오래 안 쓴 것부터 지운다 (약 14시간 분량)
pub const PROXY_CACHE_MAX: u64 = 20 << 30;
/// 이만큼 안 쓴 사본은 지운다 (초)
pub const PROXY_MAX_AGE: u64 = 30 * 24 * 3600;
/// 사본을 만든 뒤에도 디스크에 이만큼은 남긴다
const KEEP_FREE: u64 = 10 << 30;
/// 원본이 이보다 작으면(긴 변 px) 사본 없이도 이동이 빨라 만들지 않는다 (재생 못 하는 형식은 크기와 상관없이 만든다)
const NEED_OVER: u32 = 1280;

/// WebKit(macOS)이 열지 못하는 컨테이너. 이런 파일은 사본으로 재생한다
pub const UNPLAYABLE_EXT: [&str; 10] = ["mkv", "avi", "mts", "m2ts", "ts", "mpg", "mpeg", "vob", "wmv", "flv"];
/// WebKit이 재생하는 영상 코덱 (이 밖이면 컨테이너가 mp4·mov여도 사본으로 재생)
const PLAYABLE_CODECS: [&str; 4] = ["h264", "hevc", "prores", "mpeg4"];

pub fn proxies_root(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("proxies"))
}

/// 만드는 중인 사본 (앱을 끌 때 멈추고 임시 파일을 지운다)
#[derive(Default)]
pub struct ProxyJob {
    pid: Mutex<Option<(u32, String)>>,
    /// 한 번에 하나만 만든다
    one: Mutex<()>,
}

impl ProxyJob {
    pub fn kill(&self) {
        if let Some((pid, part)) = self.pid.lock().unwrap().take() {
            unsafe {
                libc::kill(pid as i32, libc::SIGKILL);
            }
            let _ = std::fs::remove_file(part);
        }
    }
}

/// 사본 만들기에 필요한 원본 정보 (ffprobe)
#[derive(Debug, Clone, PartialEq)]
pub struct Source {
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub duration: f64,
    pub codec: String,
    /// 10bit 이상
    pub deep: bool,
    /// 비월주사 (하드웨어 경로는 디인터레이스를 못 해 소프트웨어로)
    pub interlaced: bool,
}

/// ffprobe JSON에서 첫 영상 스트림. 영상이 없으면 None
pub fn parse_source(v: &serde_json::Value) -> Option<Source> {
    let s = v["streams"].as_array()?.iter().find(|s| s["codec_type"] == "video" && s["disposition"]["attached_pic"] != 1)?;
    let rate = |k: &str| {
        let (n, d) = s[k].as_str()?.split_once('/')?;
        let (n, d): (f64, f64) = (n.parse().ok()?, d.parse().ok()?);
        (d > 0.0 && n > 0.0).then_some(n / d)
    };
    let pix = s["pix_fmt"].as_str().unwrap_or("");
    let field = s["field_order"].as_str().unwrap_or("progressive");
    Some(Source {
        width: s["width"].as_u64()? as u32,
        height: s["height"].as_u64()? as u32,
        // r_frame_rate가 이상하면(가변 프레임) 평균으로
        fps: rate("r_frame_rate").filter(|f| *f <= 240.0).or_else(|| rate("avg_frame_rate")).unwrap_or(30.0),
        duration: v["format"]["duration"].as_str().and_then(|d| d.parse().ok()).or_else(|| s["duration"].as_str().and_then(|d| d.parse().ok())).unwrap_or(0.0),
        codec: s["codec_name"].as_str().unwrap_or("").to_string(),
        deep: ["10", "12", "16"].iter().any(|b| pix.contains(b)),
        interlaced: !matches!(field, "progressive" | "unknown" | ""),
    })
}

/// 확장자로 본 "WebKit이 못 여는 파일"
pub fn unplayable_ext(path: &str) -> bool {
    std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| UNPLAYABLE_EXT.contains(&e.to_ascii_lowercase().as_str()))
}

/// 사본이 필요한지: 못 여는 형식이거나, 원본이 커서 이동이 느릴 때
pub fn needs_proxy(path: &str, s: &Source) -> bool {
    unplayable_ext(path) || !PLAYABLE_CODECS.contains(&s.codec.as_str()) || s.width.max(s.height) > NEED_OVER
}

/// 사본 크기(짝수 px): 긴 변 960·짧은 변 540 안으로, 키우지는 않는다. 회전은 그대로 두므로 저장된(코딩된) 크기 기준
pub fn proxy_size(w: u32, h: u32) -> (u32, u32) {
    let (long, short) = if w >= h { (PROXY_LONG / w as f64, PROXY_SHORT / h as f64) } else { (PROXY_SHORT / w as f64, PROXY_LONG / h as f64) };
    let k = long.min(short).min(1.0);
    let even = |x: f64| (((x * k) / 2.0).round() as u32 * 2).max(2);
    (even(w as f64), even(h as f64))
}

/// 사본 하나의 예상 크기 (바이트)
pub fn proxy_bytes(duration: f64) -> u64 {
    (duration.max(0.0) * (PROXY_VIDEO_BPS + PROXY_AUDIO_BPS) / 8.0 * 1.15) as u64
}

/// ffmpeg 인자. hw: 디코딩·축소를 하드웨어에서 (프레임을 CPU로 옮기지 않음). 아니면 소프트웨어로 축소하고 비월주사는 디인터레이스
pub fn proxy_args(s: &Source, input: &str, output: &str, hw: bool) -> Vec<String> {
    let (w, h) = proxy_size(s.width, s.height);
    let gop = ((s.fps / 4.0).round() as u32).max(1);
    let mut a: Vec<String> = ["-hide_banner", "-nostdin", "-y", "-nostats", "-progress", "pipe:1"].map(String::from).to_vec();
    if hw {
        a.extend(["-threads", "1", "-hwaccel", "videotoolbox", "-hwaccel_output_format", "videotoolbox_vld"].map(String::from));
    } else {
        a.extend(["-threads", "2", "-hwaccel", "videotoolbox"].map(String::from));
    }
    a.extend(["-i".into(), input.into(), "-map".into(), "0:v:0".into(), "-map".into(), "0:a:0?".into(), "-sn".into(), "-dn".into()]);
    let vf = if hw {
        format!("scale_vt=w={w}:h={h}")
    } else {
        format!("bwdif=mode=send_frame:deint=interlaced,scale={w}:{h},format={}", if s.deep { "p010le" } else { "nv12" })
    };
    a.extend(["-vf".into(), vf]);
    a.extend(["-c:v", "hevc_videotoolbox", "-tag:v", "hvc1", "-profile:v", if s.deep { "main10" } else { "main" }].map(String::from));
    a.extend(["-b:v".into(), format!("{}", PROXY_VIDEO_BPS as u64), "-g".into(), gop.to_string(), "-fps_mode".into(), "passthrough".into()]);
    a.extend(["-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", "-f", "mp4"].map(String::from));
    a.push(output.into());
    a
}

/// -progress 출력의 한 줄에서 지금까지 만든 길이(초)
pub fn parse_progress(line: &str) -> Option<f64> {
    let v = line.strip_prefix("out_time_us=").or_else(|| line.strip_prefix("out_time_ms="))?;
    v.trim().parse::<f64>().ok().filter(|x| *x >= 0.0).map(|us| us / 1e6)
}

fn proxy_key(path: &str, len: u64, mtime: u64) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    (PROXY_VERSION, path, len, mtime).hash(&mut h);
    format!("{:016x}", h.finish())
}

#[derive(Serialize, Deserialize)]
struct Index {
    file: String,
    source: String,
}

#[derive(Serialize, Clone)]
struct ProxyProgress {
    path: String,
    ratio: f64,
    /// 인코딩이 끝나기를 기다리는 중
    paused: bool,
}

/// 다른 ffmpeg 작업(큐 인코딩, 분석, 기기 측정)이 도는 중인지
fn busy(app: &AppHandle) -> bool {
    app.state::<QueueBusy>().0.load(Ordering::SeqCst) || !app.state::<Running>().0.lock().unwrap().is_empty()
}

/// 원본의 미리보기용 사본 경로. 필요 없는 파일(작고 재생되는 파일, 영상 없음)이면 None.
/// 이미 있으면 바로, 없으면 만든 뒤 돌려준다 (긴 원본은 몇 분). 만드는 동안 "proxy-progress"를 보낸다
#[tauri::command]
pub async fn video_proxy(app: AppHandle, path: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = proxies_root(&app)?;
        let job = app.state::<ProxyJob>();
        let _one = job.one.lock().unwrap_or_else(|e| e.into_inner());
        let a = app.clone();
        let p = path.clone();
        let emit = move |ratio: f64, paused: bool| {
            let _ = a.emit("proxy-progress", ProxyProgress { path: p.clone(), ratio, paused });
        };
        let a2 = app.clone();
        make_proxy(&root, &path, &|| busy(&a2), &emit, &|pid, part| *job.pid.lock().unwrap() = pid.map(|p| (p, part.to_string())))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// video_proxy의 본체. busy가 참인 동안 ffmpeg를 멈춰 둔다(SIGSTOP). track: 만드는 중인 ffmpeg pid와 임시 파일 (끝나면 None)
pub fn make_proxy(
    root: &std::path::Path,
    path: &str,
    busy: &dyn Fn() -> bool,
    emit: &dyn Fn(f64, bool),
    track: &dyn Fn(Option<u32>, &str),
) -> Result<Option<String>, String> {
    let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let mtime = meta.modified().ok().and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    let dir = root.join(proxy_key(path, meta.len(), mtime));
    let index = dir.join("index.json");
    if let Ok(text) = std::fs::read_to_string(&index) {
        if let Ok(ix) = serde_json::from_str::<Index>(&text) {
            if std::path::Path::new(&ix.file).is_file() {
                let _ = std::fs::File::options().append(true).open(&index).and_then(|f| f.set_modified(std::time::SystemTime::now()));
                return Ok(Some(ix.file));
            }
        }
    }
    let out = Command::new(bin("ffprobe"))
        .args(["-v", "error", "-show_streams", "-show_format", "-of", "json", path])
        .output()
        .map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_slice(&out.stdout).map_err(|e| e.to_string())?;
    let Some(src) = parse_source(&v) else { return Ok(None) };
    if !needs_proxy(path, &src) {
        return Ok(None);
    }
    // 디스크가 모자라면 오래 안 쓴 사본부터 비우고, 그래도 모자라면 만들지 않는다
    let need = proxy_bytes(src.duration);
    std::fs::create_dir_all(root).map_err(|e| e.to_string())?;
    prune_cache(root, PROXY_CACHE_MAX.saturating_sub(need), PROXY_MAX_AGE, std::time::SystemTime::now());
    if free_bytes(&root.to_string_lossy()).is_some_and(|f| f < need + KEEP_FREE) {
        return Err("not enough disk space for a preview copy".into());
    }
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join("proxy.mp4").to_string_lossy().into_owned();
    let part = dir.join("proxy.part.mp4").to_string_lossy().into_owned();
    // 비월주사는 처음부터 소프트웨어로. 하드웨어가 실패하면(코덱·형식) 소프트웨어로 다시
    let tries: &[bool] = if src.interlaced { &[false] } else { &[true, false] };
    let mut err = String::new();
    for &hw in tries {
        match run(&proxy_args(&src, path, &part, hw), &part, src.duration, busy, emit, track) {
            Ok(()) => {
                std::fs::rename(&part, &file).map_err(|e| e.to_string())?;
                let ix = Index { file: file.clone(), source: path.to_string() };
                std::fs::write(&index, serde_json::to_string(&ix).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
                return Ok(Some(file));
            }
            Err(e) => err = e,
        }
    }
    let _ = std::fs::remove_dir_all(&dir);
    Err(err)
}

/// ffmpeg 한 번 실행: 낮은 우선순위, 진행률 보고, busy 동안 멈춤. 앱이 비정상 종료되면 감시 프로세스가 끝내고 임시 파일을 지운다
fn run(
    args: &[String],
    part: &str,
    duration: f64,
    busy: &dyn Fn() -> bool,
    emit: &dyn Fn(f64, bool),
    track: &dyn Fn(Option<u32>, &str),
) -> Result<(), String> {
    let mut cmd = ffmpeg_cmd();
    cmd.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(unix)]
    unsafe {
        use std::os::unix::process::CommandExt;
        cmd.pre_exec(|| {
            libc::nice(10);
            Ok(())
        });
    }
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let pid = child.id();
    track(Some(pid), part);
    spawn_reaper(std::process::id(), pid, &[part]);
    // 진행률(stdout)과 오류 끝부분(stderr)은 따로 읽는다 (멈춰 둔 동안에도 막히지 않게)
    let done = Arc::new(Mutex::new(0.0f64));
    let d2 = done.clone();
    let stdout = child.stdout.take().unwrap();
    let reader = std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Some(t) = parse_progress(&line) {
                *d2.lock().unwrap() = t;
            }
        }
    });
    let stderr = child.stderr.take().unwrap();
    let errs = std::thread::spawn(move || {
        let mut tail: std::collections::VecDeque<String> = Default::default();
        for line in BufReader::new(stderr).lines().map_while(Result::ok) {
            tail.push_back(line);
            if tail.len() > 4 {
                tail.pop_front();
            }
        }
        tail.into_iter().collect::<Vec<_>>().join(" / ")
    });
    let mut stopped = false;
    let mut last = std::time::Instant::now() - std::time::Duration::from_secs(1);
    let status = loop {
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            break st;
        }
        let b = busy();
        if b != stopped {
            unsafe {
                libc::kill(pid as i32, if b { libc::SIGSTOP } else { libc::SIGCONT });
            }
            stopped = b;
            last = std::time::Instant::now() - std::time::Duration::from_secs(1);
        }
        if last.elapsed().as_millis() >= 500 {
            last = std::time::Instant::now();
            let t = *done.lock().unwrap();
            emit(if duration > 0.0 { (t / duration).clamp(0.0, 1.0) } else { 0.0 }, b);
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    };
    track(None, part);
    let _ = reader.join();
    let tail = errs.join().unwrap_or_default();
    let ok = status.success() && std::fs::metadata(part).is_ok_and(|m| m.len() > 0);
    if !ok {
        super::diag::ffmpeg_failed("proxy", &status, args, &tail);
        let _ = std::fs::remove_file(part);
        return Err(if tail.is_empty() { format!("ffmpeg {status}") } else { tail });
    }
    emit(1.0, false);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn src(w: u32, h: u32) -> Source {
        Source { width: w, height: h, fps: 59.94, duration: 30.0, codec: "hevc".into(), deep: false, interlaced: false }
    }

    #[test]
    fn size_fits_960x540_and_keeps_shape() {
        assert_eq!(proxy_size(3840, 2160), (960, 540));
        assert_eq!(proxy_size(2160, 3840), (540, 960)); // 세로로 저장된 영상
        assert_eq!(proxy_size(4096, 2160), (960, 506));
        assert_eq!(proxy_size(1440, 1080), (720, 540));
        assert_eq!(proxy_size(640, 360), (640, 360)); // 키우지 않는다
        assert_eq!(proxy_size(721, 405), (722, 406)); // 짝수로
    }

    #[test]
    fn need_depends_on_container_codec_and_size() {
        assert!(needs_proxy("/a/b.MP4", &src(3840, 2160)));
        assert!(!needs_proxy("/a/b.mp4", &src(1280, 720)));
        assert!(needs_proxy("/a/b.MTS", &src(1280, 720)));
        assert!(needs_proxy("/a/b.mov", &Source { codec: "vp9".into(), ..src(1280, 720) }));
        assert!(!unplayable_ext("/a/mkv"));
    }

    #[test]
    fn args_pick_hardware_or_software_path() {
        let s = src(3840, 2160);
        let hw = proxy_args(&s, "in.mp4", "out.mp4", true).join(" ");
        assert!(hw.contains("-hwaccel_output_format videotoolbox_vld"), "{hw}");
        assert!(hw.contains("-vf scale_vt=w=960:h=540"), "{hw}");
        assert!(hw.contains("-profile:v main "), "{hw}");
        assert!(hw.contains("-g 15 "), "{hw}");
        assert!(hw.ends_with("-f mp4 out.mp4"), "{hw}");
        let sw = proxy_args(&Source { deep: true, interlaced: true, fps: 25.0, ..src(1920, 1080) }, "in.mts", "o.mp4", false).join(" ");
        assert!(!sw.contains("hwaccel_output_format"), "{sw}");
        assert!(sw.contains("-vf bwdif=mode=send_frame:deint=interlaced,scale=960:540,format=p010le"), "{sw}");
        assert!(sw.contains("-profile:v main10"), "{sw}");
        assert!(sw.contains("-g 6 "), "{sw}");
    }

    #[test]
    fn source_is_read_from_ffprobe_json() {
        let v = serde_json::json!({
            "streams": [
                {"codec_type": "video", "disposition": {"attached_pic": 1}, "codec_name": "mjpeg", "width": 300, "height": 300},
                {"codec_type": "video", "codec_name": "h264", "width": 1920, "height": 1080, "pix_fmt": "yuv420p10le",
                 "field_order": "tt", "r_frame_rate": "90000/1", "avg_frame_rate": "25/1"},
                {"codec_type": "audio"}
            ],
            "format": {"duration": "12.5"}
        });
        let s = parse_source(&v).unwrap();
        assert_eq!((s.width, s.height, s.codec.as_str()), (1920, 1080, "h264"));
        assert_eq!(s.fps, 25.0); // r_frame_rate가 이상하면 평균
        assert!(s.deep && s.interlaced);
        assert_eq!(s.duration, 12.5);
        assert!(parse_source(&serde_json::json!({"streams": [{"codec_type": "audio"}], "format": {}})).is_none());
    }

    #[test]
    fn progress_lines_give_seconds() {
        assert_eq!(parse_progress("out_time_us=1500000"), Some(1.5));
        assert_eq!(parse_progress("out_time_ms=2000000"), Some(2.0));
        assert_eq!(parse_progress("out_time_us=N/A"), None);
        assert_eq!(parse_progress("frame=12"), None);
    }

    /// 실제 ffmpeg로: 재생 못 하는 형식(mkv, 작은 크기) → 사본을 만들고, 두 번째는 캐시를 쓴다. 작은 mp4는 만들지 않는다.
    /// 하드웨어가 못 여는 코덱(MPEG-4 Part 2 avi)은 소프트웨어로 다시 만든다
    #[test]
    fn make_proxy_writes_once_and_skips_small_files() {
        let d = std::env::temp_dir().join(format!("dadumi-px-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let mkv = d.join("a.mkv").to_string_lossy().into_owned();
        let mp4 = d.join("b.mp4").to_string_lossy().into_owned();
        let avi = d.join("c.avi").to_string_lossy().into_owned();
        for (out, codec) in [(&mkv, "h264_videotoolbox"), (&mp4, "mpeg4"), (&avi, "mpeg4")] {
            let ok = ffmpeg_cmd()
                .args(["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=3", "-f", "lavfi", "-i", "sine=d=3"])
                .args(["-c:v", codec, "-c:a", "aac", "-shortest", out])
                .status()
                .unwrap()
                .success();
            assert!(ok);
        }
        let root = d.join("cache");
        let seen = Mutex::new(Vec::new());
        let tracked = Mutex::new(Vec::new());
        let emit = |r: f64, _p: bool| seen.lock().unwrap().push(r);
        let track = |pid: Option<u32>, _: &str| tracked.lock().unwrap().push(pid.is_some());
        let file = make_proxy(&root, &mkv, &|| false, &emit, &track).unwrap().unwrap();
        assert!(file.ends_with("/proxy.mp4"), "{file}");
        let probe = Command::new(bin("ffprobe"))
            .args(["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "csv=p=0", &file])
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&probe.stdout);
        assert!(text.contains("hevc,320,180") && text.contains("aac"), "{text}");
        assert_eq!(seen.lock().unwrap().last(), Some(&1.0));
        assert_eq!(*tracked.lock().unwrap(), vec![true, false]);
        // 두 번째: 캐시 (ffmpeg를 다시 돌리지 않음)
        let again = make_proxy(&root, &mkv, &|| false, &emit, &track).unwrap().unwrap();
        assert_eq!(again, file);
        assert_eq!(tracked.lock().unwrap().len(), 2);
        // 작고 재생되는 파일은 사본이 필요 없다
        assert_eq!(make_proxy(&root, &mp4, &|| false, &emit, &track).unwrap(), None);
        // 하드웨어 실패 → 소프트웨어 (ffmpeg 두 번)
        let soft = make_proxy(&root, &avi, &|| false, &emit, &track).unwrap().unwrap();
        assert_ne!(soft, file);
        assert_eq!(tracked.lock().unwrap().len(), 6);
        std::fs::remove_dir_all(&d).unwrap();
    }
}
