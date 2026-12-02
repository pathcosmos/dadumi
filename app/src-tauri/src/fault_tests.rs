//! 안정성 3단계(docs/stability-plan.md): 장애 주입 테스트.
//! 깨진 입력·이상한 출력·시그널을 일부러 주고, 앱 코드가 죽지 않고 사람이 읽을 오류를 내는지 본다.
//! ffmpeg/ffprobe가 필요하다 (Homebrew 또는 번들). 임시 파일은 테스트마다 따로 만들고 지운다.
use super::*;
use std::sync::mpsc;
use std::path::{Path, PathBuf};

fn tmp(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("dadumi-fault-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

/// ffmpeg로 시험 영상을 만든다 (testsrc + 사인파). extra는 출력 앞 인자
fn make_media(path: &Path, input: &str, extra: &[&str]) {
    let st = Command::new(bin("ffmpeg"))
        .args(["-hide_banner", "-loglevel", "error", "-y"])
        .args(["-f", "lavfi", "-i", input])
        .args(extra)
        .arg(path)
        .status()
        .unwrap();
    assert!(st.success(), "시험 영상을 만들지 못함: {}", path.display());
}

fn video(path: &Path, size: &str, rate: &str, secs: &str) {
    let input = format!("testsrc2=s={size}:r={rate}:d={secs}");
    let lavfi_audio = format!("sine=f=440:d={secs}");
    // 키프레임 간격: 실제 카메라 영상처럼 자주 (프레임이 적은 영상은 1)
    let gop = if rate.parse::<f64>().is_ok_and(|r| r <= 2.0) { "1" } else { "15" };
    let st = Command::new(bin("ffmpeg"))
        .args(["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", &input, "-f", "lavfi", "-i", &lavfi_audio])
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", "-g", gop, "-c:a", "aac", "-shortest"])
        .arg(path)
        .status()
        .unwrap();
    assert!(st.success(), "시험 영상을 만들지 못함: {}", path.display());
}

fn truncate_half(src: &Path, dst: &Path) {
    let bytes = std::fs::read(src).unwrap();
    std::fs::write(dst, &bytes[..bytes.len() / 2]).unwrap();
}

fn corrupt_header(src: &Path, dst: &Path) {
    let mut bytes = std::fs::read(src).unwrap();
    for (i, b) in bytes.iter_mut().take(2048).enumerate() {
        *b = (i * 31 % 251) as u8;
    }
    std::fs::write(dst, bytes).unwrap();
}

// ───────── 재현: 고치기 전에 실패해야 하는 것들 ─────────

/// stderr 끝부분을 자를 때 한글 파일 이름이 있어도 문자 경계에서 panic하면 안 된다
#[test]
fn tail_str_never_splits_a_character() {
    let s = "여행".repeat(3000); // 한 글자 3바이트, 18000바이트
    for max in [1usize, 2, 3, 4, 3999, 4000, 4001, 17999, 18000, 20000] {
        let t = tail_str(&s, max);
        assert!(t.len() <= max.max(0), "max={max} len={}", t.len());
        assert!(s.ends_with(t));
        assert!(t.chars().all(|c| c == '여' || c == '행'), "잘린 글자 없음");
    }
    assert_eq!(tail_str("abc", 10), "abc");
    assert_eq!(tail_str("", 4), "");
}

/// 문제의 원인 기록: 예전 방식(바이트 위치로 자르기)은 한글이 있으면 panic한다
#[test]
#[should_panic(expected = "byte index")]
fn old_byte_slice_panics_on_multibyte_text() {
    let s = "여행".repeat(3000);
    let _ = s[s.len() - 4000..].to_string();
}

/// 유효하지 않은 UTF-8 줄을 만나도 끝까지 읽어야 한다 (읽기를 멈추면 파이프가 차서 ffmpeg가 멈춘다)
#[test]
fn lossy_lines_keep_reading_after_invalid_utf8() {
    let data: Vec<u8> = [&b"first\n"[..], &[0xff, 0xfe, b'x', b'\n'], b"third\r\n", b"last-without-newline"].concat();
    // 예전 방식(std)은 두 번째 줄에서 멈춘다 — 이 동작이 문제의 원인
    let old: Vec<String> = std::io::BufReader::new(&data[..]).lines().map_while(Result::ok).collect();
    assert_eq!(old, vec!["first".to_string()]);
    let got: Vec<String> = lines_lossy(std::io::BufReader::new(&data[..])).collect();
    assert_eq!(got.len(), 4, "{got:?}");
    assert_eq!(got[0], "first");
    assert!(got[1].contains('\u{fffd}') && got[1].ends_with('x'));
    assert_eq!(got[2], "third");
    assert_eq!(got[3], "last-without-newline");
}

/// 실제 프로세스로: 앞쪽에 깨진 줄이 있어도 stderr 300KB를 다 비워 자식이 끝난다
#[test]
fn child_with_invalid_utf8_stderr_is_drained_and_exits() {
    let mut child = Command::new("/bin/sh")
        .args(["-c", r#"printf '\377bad\n' >&2; head -c 300000 /dev/zero | tr '\0' x >&2; echo >&2; echo done >&2"#])
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let stderr = child.stderr.take().unwrap();
    let reader = std::thread::spawn(move || lines_lossy(std::io::BufReader::new(stderr)).last());
    let start = std::time::Instant::now();
    while child.try_wait().unwrap().is_none() {
        assert!(start.elapsed().as_secs() < 20, "자식이 stderr 파이프에 막혀 끝나지 않음");
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    assert_eq!(reader.join().unwrap().as_deref(), Some("done"));
}

/// 한 스레드가 잠금을 쥔 채 panic해도 다른 곳이 연쇄로 panic하지 않는다 (종료 처리·창 닫기 처리가 같은 잠금을 쓴다)
#[test]
fn poisoned_lock_does_not_cascade() {
    let m = Arc::new(Mutex::new(vec![1, 2, 3]));
    let m2 = m.clone();
    let _ = std::thread::spawn(move || {
        let _g = m2.lock().unwrap();
        panic!("잠금을 쥔 채 panic (테스트용)");
    })
    .join();
    assert!(m.is_poisoned());
    assert_eq!(*m.lock_safe(), vec![1, 2, 3]);
    m.lock_safe().push(4);
    assert_eq!(m.lock_safe().len(), 4);
}

// ───────── 깨진 미디어 행렬 ─────────

#[derive(Debug, Clone, PartialEq)]
enum Outcome {
    Ok,
    Err(String),
    Panic(String),
    Timeout,
}

/// 별도 스레드에서 돌려 panic과 멈춤(시간 초과)을 잡는다
fn attempt<T: Send + 'static>(secs: u64, f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Outcome {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f));
        let _ = tx.send(match r {
            Ok(Ok(_)) => Outcome::Ok,
            Ok(Err(e)) => Outcome::Err(e),
            Err(p) => Outcome::Panic(p.downcast_ref::<String>().cloned().or_else(|| p.downcast_ref::<&str>().map(|s| s.to_string())).unwrap_or_default()),
        });
    });
    rx.recv_timeout(std::time::Duration::from_secs(secs)).unwrap_or(Outcome::Timeout)
}

fn block<T>(f: impl std::future::Future<Output = T>) -> T {
    tauri::async_runtime::block_on(f)
}

/// 시험 파일 모음: (이름, 경로, 소리만 있는 파일인지)
fn media_set(d: &Path) -> Vec<(String, PathBuf)> {
    let mut v: Vec<(String, PathBuf)> = Vec::new();
    let mut add = |name: &str, p: PathBuf| v.push((name.to_string(), p));
    let good_mp4 = d.join("good.mp4");
    video(&good_mp4, "320x180", "30", "2");
    let good_mkv = d.join("good.mkv");
    video(&good_mkv, "320x180", "30", "2");
    let good_mts = d.join("good.mts");
    make_media(&good_mts, "testsrc2=s=320x180:r=30:d=2", &["-f", "lavfi", "-i", "sine=d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", "-g", "15", "-c:a", "aac", "-shortest", "-f", "mpegts"]);
    add("정상 mp4", good_mp4.clone());
    add("정상 mkv", good_mkv.clone());
    add("정상 mts", good_mts.clone());
    for (label, src, ext) in [("mp4", &good_mp4, "mp4"), ("mkv", &good_mkv, "mkv"), ("mts", &good_mts, "mts")] {
        let t = d.join(format!("half.{ext}"));
        truncate_half(src, &t);
        add(&format!("절반 잘린 {label}"), t);
        let c = d.join(format!("corrupt.{ext}"));
        corrupt_header(src, &c);
        add(&format!("헤더 깨진 {label}"), c);
        let z = d.join(format!("zero.{ext}"));
        std::fs::write(&z, b"").unwrap();
        add(&format!("0바이트 {label}"), z);
    }
    let fake = d.join("fake.mp4");
    std::fs::write(&fake, "이 파일은 영상이 아니라 글입니다\n".repeat(50)).unwrap();
    add("글 파일(.mp4)", fake);
    let audio_only = d.join("audio-only.mp4");
    make_media(&audio_only, "sine=f=440:d=2", &["-c:a", "aac"]);
    add("소리만 있는 mp4", audio_only);
    let tiny = d.join("tiny.mp4");
    video(&tiny, "16x16", "30", "2");
    add("극단 해상도 16x16", tiny);
    let big = d.join("huge.mp4");
    video(&big, "7680x4320", "2", "1");
    add("극단 해상도 8K", big);
    let slow = d.join("fps1.mp4");
    video(&slow, "320x180", "1", "3");
    add("극단 fps 1", slow);
    let fast = d.join("fps240.mp4");
    video(&fast, "320x180", "240", "1");
    add("극단 fps 240", fast);
    let korean = d.join("여행 영상 😀.mp4");
    std::fs::copy(&good_mp4, &korean).unwrap();
    add("한글·이모지 이름", korean);
    v
}

/// 모든 파일 × 모든 기능이 panic 없이, 멈추지 않고 끝난다. 결과 표는 --nocapture로 본다.
#[test]
fn media_fault_matrix_never_panics_or_hangs() {
    let d = tmp("matrix");
    let files = media_set(&d);
    let cache = d.join("cache");
    let mut bad: Vec<String> = Vec::new();
    let mut table = String::new();
    let mut results: Vec<(String, Vec<(&str, Outcome)>)> = Vec::new();
    for (name, path) in &files {
        let p = path.to_string_lossy().into_owned();
        let ops: Vec<(&str, Outcome)> = vec![
            ("probe", {
                let p = p.clone();
                attempt(30, move || probe(p).map(|_| ()))
            }),
            ("썸네일", {
                let (p, root) = (p.clone(), cache.join("t"));
                attempt(60, move || make_thumbs(&root, &p, 1.0, std::time::Duration::ZERO, &mut |_| {}).map(|_| ()))
            }),
            ("빠른 썸네일", {
                let (p, root) = (p.clone(), cache.join("q"));
                attempt(60, move || make_quick_thumbs(&root, &p, 1.0, &[(0.0, 1.5)], 8, &mut |_| {}).map(|_| ()))
            }),
            ("사본", {
                let (p, root) = (p.clone(), cache.join("x"));
                attempt(90, move || proxy::make_proxy(&root, &p, &|| false, &|_, _| {}, &|_, _| {}).map(|_| ()))
            }),
            ("파형", {
                let p = p.clone();
                attempt(30, move || block(audio_peaks(p, 2.0, 100)).map(|_| ()))
            }),
            ("음량", {
                let p = p.clone();
                attempt(30, move || block(audio_loudness(p)).map(|_| ()))
            }),
            ("색 분석", {
                let p = p.clone();
                attempt(60, move || block(analyze_color(p, 2.0, 3)).map(|_| ()))
            }),
            ("프레임", {
                let p = p.clone();
                attempt(30, move || block(render_frame(p, 0.5, "null".into(), "fault".into())).map(|_| ()))
            }),
        ];
        let mut row = format!("{name:<22}");
        for (op, out) in &ops {
            let cell = match out {
                Outcome::Ok => "ok".to_string(),
                Outcome::Err(e) => format!("err({})", e.lines().next().unwrap_or("").chars().take(40).collect::<String>()),
                Outcome::Panic(m) => format!("PANIC({m})"),
                Outcome::Timeout => "TIMEOUT".to_string(),
            };
            row.push_str(&format!(" | {op}: {cell}"));
            if matches!(out, Outcome::Panic(_) | Outcome::Timeout) {
                bad.push(format!("{name} / {op}: {out:?}"));
            }
            if let Outcome::Err(e) = out {
                if e.trim().is_empty() {
                    bad.push(format!("{name} / {op}: 빈 오류 메시지"));
                }
            }
        }
        table.push_str(&row);
        table.push('\n');
        results.push((name.clone(), ops));
    }
    eprintln!("{table}");
    // 정상 파일은 모든 기능이 성공해야 한다 (한글·이모지 이름, 극단 해상도·fps 포함)
    let healthy = |n: &str| n.starts_with("정상") || n.starts_with("극단") || n.starts_with("한글");
    for (name, row) in &results {
        for (op, out) in row {
            if healthy(name) && *out != Outcome::Ok {
                bad.push(format!("{name} / {op}: 정상 파일인데 {out:?}"));
            }
            // 깨진 파일의 probe 오류는 사람이 읽을 문장이어야 한다: 내부 표시([… @ 0x…])·전체 경로 없이
            if let (true, Outcome::Err(e)) = (*op == "probe", out) {
                if e.contains(" @ 0x") || e.contains(d.to_string_lossy().as_ref()) || !e.starts_with("영상·음악 파일을 읽을 수 없습니다") {
                    bad.push(format!("{name} / probe: 읽기 어려운 오류: {e}"));
                }
            }
        }
    }
    // 소리만 있는 파일은 probe가 통과하되 영상 정보가 없다 (화면이 영상으로 받지 않는다)
    let audio_only = probe(d.join("audio-only.mp4").to_string_lossy().into_owned()).unwrap();
    assert!(audio_only.width.is_none() && audio_only.has_audio, "width={:?} has_audio={}", audio_only.width, audio_only.has_audio);
    let _ = std::fs::remove_dir_all(&d);
    assert!(bad.is_empty(), "문제:\n{}\n\n{table}", bad.join("\n"));
}

// ───────── 순수 함수: 오류 문장·극단값 ─────────

#[test]
fn error_detail_keeps_one_readable_line() {
    let raw = "[mov,mp4,m4a,3gp,3g2,mj2 @ 0x7abb02c000] moov atom not found\n/Users/x/여행/a.mov: Invalid data found when processing input\n";
    assert_eq!(error_detail(raw, "/Users/x/여행/a.mov"), "Invalid data found when processing input");
    assert_eq!(error_detail("[matroska,webm @ 0x76] EBML header parsing failed", "/p"), "EBML header parsing failed");
    assert_eq!(error_detail("", "/p"), "");
    // 아주 긴 줄도 잘리고 한글이 쪼개지지 않는다
    let long = "가".repeat(500);
    assert!(error_detail(&long, "/p").len() <= 200);
}

#[test]
fn failure_text_names_the_signal_when_stderr_is_empty() {
    use std::os::unix::process::ExitStatusExt;
    let killed = std::process::ExitStatus::from_raw(9); // SIGKILL
    let t = failure_text(Some(&killed), "  \n");
    assert!(t.contains("signal 9"), "{t}");
    let failed = std::process::ExitStatus::from_raw(1 << 8); // exit 1
    assert!(failure_text(Some(&failed), "").contains("exit 1"));
    assert!(failure_text(None, "").contains("unknown"));
    // stderr가 있으면 그대로
    assert_eq!(failure_text(Some(&killed), "No space left on device"), "No space left on device");
}

#[test]
fn proxy_size_and_bytes_survive_extreme_input() {
    for (w, h) in [(0u32, 0u32), (0, 1080), (1920, 0), (1, 1), (2, 2), (u32::MAX, 1), (1, u32::MAX), (u32::MAX, u32::MAX), (7680, 4320), (4320, 7680)] {
        let (pw, ph) = proxy::proxy_size(w, h);
        assert!(pw >= 2 && ph >= 2 && pw % 2 == 0 && ph % 2 == 0, "{w}x{h} → {pw}x{ph}");
        assert!(pw <= 960 || ph <= 960 || (w == 0 || h == 0), "{w}x{h} → {pw}x{ph}");
    }
    for d in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY, -5.0, 0.0, 1e300] {
        let _ = proxy::proxy_bytes(d); // panic하지 않는다
    }
}

#[test]
fn parse_source_survives_odd_ffprobe_json() {
    use serde_json::json;
    for v in [
        json!({}),
        json!({"streams": []}),
        json!({"streams": [{"codec_type": "video"}]}),
        json!({"streams": [{"codec_type": "video", "width": 0, "height": 0, "r_frame_rate": "0/0"}]}),
        json!({"streams": [{"codec_type": "video", "width": 4294967296u64, "height": -1, "r_frame_rate": "x/y", "avg_frame_rate": "1/0"}]}),
        json!({"streams": [{"codec_type": "video", "width": 10, "height": 10, "r_frame_rate": "60/1"}], "format": {"duration": "NaN"}}),
        json!({"streams": "not a list"}),
    ] {
        let _ = proxy::parse_source(&v);
    }
    let s = proxy::parse_source(&json!({"streams": [{"codec_type": "video", "width": 1920, "height": 1080, "r_frame_rate": "30000/1001"}]})).unwrap();
    assert!((s.fps - 29.97).abs() < 0.01);
}

// ───────── 프로세스 장애 ─────────

/// 앱이 kill -9 되면(여기서는 앱 역할 프로세스) 실제 ffmpeg 인코딩이 고아로 남지 않고 .part도 지워진다
#[test]
fn real_ffmpeg_is_reaped_and_part_removed_when_app_is_killed() {
    use std::os::unix::process::ExitStatusExt;
    let d = tmp("reap");
    let part = d.join("out.mp4.part");
    let part_s = part.to_string_lossy().into_owned();
    let mut app = Command::new("sleep").arg("120").spawn().unwrap();
    // 오래 걸리는 실제 인코딩 (10분 분량, 느린 프리셋이라 테스트 중에 끝나지 않는다)
    let mut ff = ffmpeg_cmd()
        .args(["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=600"])
        .args(["-c:v", "libx264", "-preset", "slow", "-f", "mp4"])
        .arg(&part)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    spawn_reaper(app.id(), ff.id(), &[part_s.as_str()]);
    let start = std::time::Instant::now();
    while !part.exists() {
        assert!(start.elapsed().as_secs() < 10, "ffmpeg가 출력을 만들지 않음");
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    assert!(ff.try_wait().unwrap().is_none(), "ffmpeg가 벌써 끝남");
    // 앱 강제 종료 (회수까지: 좀비로 남으면 감시 프로세스가 살아 있다고 본다)
    unsafe { libc::kill(app.id() as i32, libc::SIGKILL) };
    app.wait().unwrap();
    let t = std::time::Instant::now();
    let st = ff.wait().unwrap();
    assert!(t.elapsed().as_secs() < 8, "고아 ffmpeg가 {}초 넘게 살아 있음", t.elapsed().as_secs());
    assert_eq!(st.signal(), Some(libc::SIGKILL), "{st:?}");
    std::thread::sleep(std::time::Duration::from_millis(500));
    assert!(!part.exists(), ".part가 남음");
    let _ = std::fs::remove_dir_all(&d);
}

/// ffmpeg가 먼저 kill -9 되면 감시 프로세스는 조용히 끝나고, 앱이 살아 있으니 .part는 건드리지 않는다 (지우는 것은 앱의 실패 처리)
#[test]
fn reaper_ends_quietly_when_ffmpeg_is_killed_but_app_lives() {
    let d = tmp("reap2");
    let part = d.join("o.mp4.part");
    std::fs::write(&part, b"x").unwrap();
    let mut app = Command::new("sleep").arg("30").spawn().unwrap();
    let mut ff = Command::new("sleep").arg("60").spawn().unwrap();
    spawn_reaper(app.id(), ff.id(), &[part.to_string_lossy().as_ref()]);
    unsafe { libc::kill(ff.id() as i32, libc::SIGKILL) };
    ff.wait().unwrap();
    std::thread::sleep(std::time::Duration::from_millis(2500));
    assert!(part.exists(), "앱이 살아 있는데 .part를 지웠음");
    let _ = app.kill();
    let _ = app.wait();
    let _ = std::fs::remove_dir_all(&d);
}
