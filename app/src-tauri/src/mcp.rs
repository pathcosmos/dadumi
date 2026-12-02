//! MCP(Model Context Protocol) 서버: AI 에이전트(Claude, Codex …)가 Dadumi의 상태를 읽고 명령한다.
//!
//! - 앱: `~/Library/Application Support/com.pathcosmos.dadumi/mcp.sock`(이 사용자만 읽고 쓰기)에서
//!   한 줄짜리 JSON 요청 `{"tool","args"}`를 받아 화면(React)에 `mcp-call` 이벤트로 넘기고,
//!   화면이 `mcp_reply`로 돌려준 답을 한 줄로 보낸다. 상태(프로젝트·큐)는 화면이 갖고 있기 때문이다.
//! - 브리지: `Dadumi.app/Contents/MacOS/dadumi --mcp`. 에이전트가 stdio로 붙는 MCP 서버.
//!   초기화·도구 목록은 스스로 답하고, 도구 호출만 소켓으로 앱에 넘긴다 (앱이 꺼져 있으면 켠다).
//!   그래서 에이전트 쪽 설정은 앱이 켜져 있든 아니든 같고, 앱을 다시 켜도 연결이 끊기지 않는다.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Condvar, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

use super::LockExt;

const IDENTIFIER: &str = "com.pathcosmos.dadumi";
/// 지원하는 MCP 버전 (새것부터). 클라이언트가 이 중 하나를 달라면 그대로, 아니면 첫 번째로 답한다
const PROTOCOL_VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

/// 소켓 위치. `DADUMI_MCP_SOCKET`으로 바꿀 수 있다 (개발 빌드를 설치한 앱과 따로 돌릴 때)
pub fn socket_path() -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("DADUMI_MCP_SOCKET").filter(|p| !p.is_empty()) {
        return Some(PathBuf::from(p));
    }
    let home = std::env::var_os("HOME")?;
    Some(Path::new(&home).join("Library/Application Support").join(IDENTIFIER).join("mcp.sock"))
}

// ───────── 도구 ─────────

const INSTRUCTIONS: &str = "Dadumi is a macOS video editor that joins and trims clips, adds music and encodes to MP4. \
Start with get_status. To edit, read the project with get_project, change it (clips[].segments are seconds in each source file), \
and send it back with set_project; or write a .dadumi file and use open_project. Then enqueue and start_encoding, and poll get_queue \
until every job is done. Paths must be absolute. The window shows everything you do, and the user can undo timeline changes.";

/// 도구가 하는 일의 성격 (MCP tool annotations). 클라이언트가 묻지 않고 실행할지 정할 때 쓴다
#[derive(Clone, Copy)]
enum Kind {
    /// 읽기만
    Read,
    /// 바꾸지만 되돌리거나 다시 해도 괜찮음
    Edit,
    /// 저장하지 않은 변경을 버리거나 파일을 덮어쓰거나 작업을 멈춤
    Destructive,
}

fn tool(name: &str, kind: Kind, description: &str, properties: Value, required: &[&str]) -> Value {
    let annotations = match kind {
        Kind::Read => json!({ "readOnlyHint": true, "openWorldHint": false }),
        Kind::Edit => json!({ "readOnlyHint": false, "destructiveHint": false, "openWorldHint": false }),
        Kind::Destructive => json!({ "readOnlyHint": false, "destructiveHint": true, "openWorldHint": false }),
    };
    json!({
        "name": name,
        "description": description,
        "inputSchema": { "type": "object", "properties": properties, "required": required, "additionalProperties": false },
        "annotations": annotations,
    })
}

/// 에이전트에게 보이는 도구 목록. 실제 처리는 화면(app/src/core/mcp.ts, App.tsx)이 한다
pub fn tools() -> Value {
    let project_doc = json!({
        "type": "object",
        "description": "A .dadumi document, as get_project returns it (schema: docs/dadumi-project.schema.json). Clip and music paths must be absolute; Dadumi reads missing durations and sizes from the files.",
    });
    json!([
        tool("get_status", Kind::Read,
            "What Dadumi is doing now: the open project (name, file, unsaved changes, clip and music counts, length, problems that block encoding), the encoding queue summary, and the message shown at the top of the window.",
            json!({}), &[]),
        tool("get_project", Kind::Read,
            "The current project as a .dadumi document: name, mode, clips (each with segments to keep, in seconds of that source file), music and output settings. Change it and pass it to set_project.",
            json!({}), &[]),
        tool("set_project", Kind::Edit,
            "Change the current project with a .dadumi document: clips and music given replace the timeline and music list; name and mode are set if given; settings keys given are changed. Anything left out keeps its current value (app and version may be left out too). The project keeps its file (save_project writes there) and shows as unsaved. Timeline and music changes can be undone in the app.",
            json!({ "project": project_doc }), &["project"]),
        tool("open_project", Kind::Destructive,
            "Open a .dadumi project file. Fails if the current project has unsaved changes, unless discard_unsaved is true.",
            json!({
                "path": { "type": "string", "description": "Absolute path of a .dadumi file" },
                "discard_unsaved": { "type": "boolean", "description": "Drop unsaved changes in the current project" },
            }), &["path"]),
        tool("add_files", Kind::Edit,
            "Add videos to the end of the timeline and audio files to the music list. A video already on the timeline isn't added again; use segments in set_project for several ranges of one file.",
            json!({ "paths": { "type": "array", "items": { "type": "string" }, "description": "Absolute paths" } }), &["paths"]),
        tool("save_project", Kind::Destructive,
            "Save the project. Without path, saves to the project's file (fails for a project that was never saved). With path, saves there (.dadumi is added if missing) and that becomes the project's file.",
            json!({ "path": { "type": "string", "description": "Absolute path to save to" } }), &[]),
        tool("update_settings", Kind::Edit,
            "Change output settings (same keys and values as settings in a .dadumi file, e.g. resolution, codec, musicFadeOutSec, outputDir, nameRule), the project name, or the mode. Keys you leave out keep their values. Returns the settings now in effect and any keys that were rejected.",
            json!({
                "settings": { "type": "object", "description": "Settings to change" },
                "name": { "type": "string", "description": "Project name ({name}/{project} in nameRule)" },
                "mode": { "enum": ["join", "each"], "description": "join: the whole timeline as one video; each: one video per clip" },
            }), &[]),
        tool("enqueue", Kind::Edit,
            "Add the current project to the encoding queue without any dialog. The output file goes to settings.outputDir, named by settings.nameRule (an existing file is never overwritten). Dadumi picks the fastest method that keeps the same picture, which can take up to a minute to measure. In each mode, one job per clip. Encoding doesn't start until start_encoding.",
            json!({}), &[]),
        tool("get_queue", Kind::Read,
            "Every job in the encoding queue: id, name, status (queued, running, done, failed, cancelled), progress from 0 to 1, estimated seconds left, output path and error.",
            json!({}), &[]),
        tool("start_encoding", Kind::Edit,
            "Start encoding the queued jobs one after another. When the queue runs out, Dadumi pauses again.",
            json!({}), &[]),
        tool("pause_encoding", Kind::Edit,
            "Stop starting new jobs. A job that is already encoding keeps going; use cancel_job to stop it.",
            json!({}), &[]),
        tool("cancel_job", Kind::Destructive,
            "Cancel a queued or running job. A running job stops and its unfinished output file is deleted.",
            json!({ "id": { "type": "string", "description": "Job id from get_queue" } }), &["id"]),
        tool("retry_job", Kind::Edit,
            "Put a failed or cancelled job back in the queue. It starts with the next start_encoding.",
            json!({ "id": { "type": "string", "description": "Job id from get_queue" } }), &["id"]),
        tool("remove_job", Kind::Edit,
            "Remove a job that isn't running from the queue list. A finished job's output file is kept.",
            json!({ "id": { "type": "string", "description": "Job id from get_queue" } }), &["id"]),
        tool("clear_finished", Kind::Edit,
            "Remove every done, failed and cancelled job from the queue list. Output files are kept.",
            json!({}), &[]),
        tool("get_frame", Kind::Read,
            "A still image (640 px wide JPEG) of the timeline at a time, to check cuts and color by eye. By default it shows the color correction the encode will use.",
            json!({
                "time": { "type": "number", "minimum": 0, "description": "Seconds on the timeline (the edited video). Default: the playhead" },
                "original": { "type": "boolean", "description": "Show the source without color correction" },
            }), &[]),
        tool("list_presets", Kind::Read,
            "Saved presets: each is a name with output settings and a music list.",
            json!({}), &[]),
        tool("apply_preset", Kind::Edit,
            "Apply a saved preset: replaces the output settings and the music list with the preset's.",
            json!({ "name": { "type": "string", "description": "Preset name from list_presets" } }), &["name"]),
        tool("save_preset", Kind::Edit,
            "Save the current output settings and music list as a preset (a preset with the same name is replaced).",
            json!({ "name": { "type": "string", "description": "Preset name" } }), &["name"]),
    ])
}

fn known_tool(name: &str) -> bool {
    tools().as_array().is_some_and(|ts| ts.iter().any(|t| t["name"] == name))
}

/// 화면이 답할 때까지 기다리는 최대 시간: 파일을 읽거나(외장 드라이브의 많은 파일) 속도를 재는 도구는 길게
fn timeout(tool: &str) -> Duration {
    match tool {
        "enqueue" => Duration::from_secs(15 * 60),
        "open_project" | "set_project" | "add_files" => Duration::from_secs(5 * 60),
        "get_frame" => Duration::from_secs(90),
        _ => Duration::from_secs(30),
    }
}

// ───────── 앱: 소켓 요청 → 화면 ─────────

type Reply = Result<Value, String>;

/// 소켓에서 받은 호출과 화면의 답을 잇는다
#[derive(Default)]
pub struct McpHub {
    ready: Mutex<bool>,
    ready_cv: Condvar,
    pending: Mutex<HashMap<u64, mpsc::Sender<Reply>>>,
    seq: AtomicU64,
}

impl McpHub {
    fn set_ready(&self) {
        *self.ready.lock_safe() = true;
        self.ready_cv.notify_all();
    }

    /// 화면이 준비되기를 기다렸다가(막 켜진 앱) 호출을 넘기고 답을 기다린다
    fn call(&self, emit: impl FnOnce(Value) -> Result<(), String>, tool: &str, args: Value, ready_wait: Duration, wait: Duration) -> Reply {
        {
            let g = self.ready.lock_safe();
            let (g, _) = self.ready_cv.wait_timeout_while(g, ready_wait, |r| !*r).unwrap_or_else(std::sync::PoisonError::into_inner);
            if !*g {
                return Err("Dadumi's window isn't ready yet. Try again in a moment.".into());
            }
        }
        let id = self.seq.fetch_add(1, Ordering::SeqCst) + 1;
        let (tx, rx) = mpsc::channel();
        self.pending.lock_safe().insert(id, tx);
        let r = emit(json!({ "id": id, "tool": tool, "args": args })).and_then(|_| {
            rx.recv_timeout(wait)
                .unwrap_or_else(|_| Err(format!("Dadumi didn't answer within {} seconds.", wait.as_secs())))
        });
        self.pending.lock_safe().remove(&id);
        r
    }

    fn reply(&self, id: u64, r: Reply) {
        if let Some(tx) = self.pending.lock_safe().remove(&id) {
            let _ = tx.send(r);
        }
    }
}

/// 화면이 `mcp-call`을 받을 준비가 됐다
#[tauri::command]
pub fn mcp_ready(hub: State<'_, McpHub>) {
    hub.set_ready();
}

/// 화면의 답: ok면 value가 결과, 아니면 error가 사람이 읽을 이유
#[tauri::command]
pub fn mcp_reply(hub: State<'_, McpHub>, id: u64, ok: bool, value: Option<Value>, error: Option<String>) {
    hub.reply(id, if ok { Ok(value.unwrap_or(Value::Null)) } else { Err(error.unwrap_or_else(|| "Failed.".into())) });
}

/// 소켓을 연다. 다른 Dadumi가 이미 듣고 있으면 그대로 둔다 (설치한 앱과 개발 빌드를 함께 켰을 때)
fn bind(path: &Path) -> std::io::Result<UnixListener> {
    if UnixStream::connect(path).is_ok() {
        return Err(std::io::Error::new(std::io::ErrorKind::AddrInUse, "another Dadumi is already serving MCP"));
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let _ = std::fs::remove_file(path);
    let l = UnixListener::bind(path)?;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))?;
    Ok(l)
}

/// 앱 시작 때 부른다: 소켓 요청을 받는 스레드
pub fn serve(app: AppHandle) {
    let Some(path) = socket_path() else { return };
    let listener = match bind(&path) {
        Ok(l) => l,
        Err(e) => return eprintln!("mcp: {}: {e}", path.display()),
    };
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let app = app.clone();
            std::thread::spawn(move || {
                let reader = match stream.try_clone() {
                    Ok(r) => r,
                    Err(_) => return,
                };
                serve_lines(reader, stream, |tool, args| {
                    let hub = app.state::<McpHub>();
                    hub.call(
                        |payload| app.emit("mcp-call", payload).map_err(|e| e.to_string()),
                        tool,
                        args,
                        Duration::from_secs(60),
                        timeout(tool),
                    )
                });
            });
        }
    });
}

/// 종료할 때 소켓 파일을 지운다 (내가 연 것일 때만 — 다른 Dadumi가 듣고 있으면 연결되므로 그대로)
pub fn cleanup() {
    if let Some(p) = socket_path() {
        if UnixStream::connect(&p).is_err() {
            let _ = std::fs::remove_file(p);
        }
    }
}

/// 연결 하나: 요청 한 줄마다 답 한 줄
fn serve_lines(reader: impl Read, mut writer: impl Write, mut call: impl FnMut(&str, Value) -> Reply) {
    for line in BufReader::new(reader).lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let out = match serde_json::from_str::<Value>(&line) {
            Ok(req) => match req["tool"].as_str() {
                Some(t) if known_tool(t) => match call(t, req.get("args").cloned().unwrap_or(json!({}))) {
                    Ok(v) => json!({ "ok": true, "result": v }),
                    Err(e) => json!({ "ok": false, "error": e }),
                },
                _ => json!({ "ok": false, "error": "Unknown tool." }),
            },
            Err(e) => json!({ "ok": false, "error": format!("Bad request: {e}") }),
        };
        if writeln!(writer, "{out}").and_then(|_| writer.flush()).is_err() {
            break;
        }
    }
}

// ───────── 브리지: stdio MCP ↔ 앱 ─────────

/// `dadumi --mcp`: 표준 입출력으로 MCP를 말한다. 돌려주는 값은 종료 코드
pub fn bridge() -> i32 {
    let stdin = std::io::stdin();
    let mut out = std::io::stdout().lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let resp = match serde_json::from_str::<Value>(&line) {
            Ok(msg) => handle_rpc(&msg, &mut call_app),
            Err(e) => Some(json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": format!("Parse error: {e}") } })),
        };
        if let Some(r) = resp {
            if writeln!(out, "{r}").and_then(|_| out.flush()).is_err() {
                break;
            }
        }
    }
    0
}

/// JSON-RPC 메시지 하나를 처리한다. 알림(id 없음)에는 답하지 않는다
fn handle_rpc(msg: &Value, call: &mut impl FnMut(&str, &Value) -> Reply) -> Option<Value> {
    let id = msg.get("id")?.clone();
    let ok = |result: Value| Some(json!({ "jsonrpc": "2.0", "id": id, "result": result }));
    let err = |code: i64, message: &str| Some(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }));
    let params = msg.get("params").cloned().unwrap_or(json!({}));
    match msg["method"].as_str() {
        Some("initialize") => {
            let asked = params["protocolVersion"].as_str().unwrap_or("");
            let version = PROTOCOL_VERSIONS.iter().find(|v| **v == asked).unwrap_or(&PROTOCOL_VERSIONS[0]);
            ok(json!({
                "protocolVersion": version,
                "capabilities": { "tools": { "listChanged": false } },
                "serverInfo": { "name": "dadumi", "title": "Dadumi", "version": env!("CARGO_PKG_VERSION") },
                "instructions": INSTRUCTIONS,
            }))
        }
        Some("ping") => ok(json!({})),
        Some("tools/list") => ok(json!({ "tools": tools() })),
        Some("tools/call") => {
            let Some(name) = params["name"].as_str() else { return err(-32602, "Missing tool name") };
            if !known_tool(name) {
                return err(-32602, &format!("Unknown tool: {name}"));
            }
            let args = params.get("arguments").cloned().unwrap_or(json!({}));
            ok(match call(name, &args) {
                Ok(v) => json!({ "content": tool_content(v), "isError": false }),
                Err(e) => json!({ "content": [{ "type": "text", "text": e }], "isError": true }),
            })
        }
        Some(m) => err(-32601, &format!("Method not found: {m}")),
        None => err(-32600, "Invalid request"),
    }
}

/// 도구 결과를 MCP 내용으로: 보통은 JSON 글 하나. 화면이 그림 파일(`_imageFile`)을 돌려주면
/// 그 파일을 읽어 그림으로 넣고(에이전트가 볼 수 있게) 나머지 칸은 글로 붙인다. 읽은 그림 파일은 지운다
fn tool_content(mut v: Value) -> Value {
    let text = |v: &Value| json!({ "type": "text", "text": serde_json::to_string_pretty(v).unwrap_or_default() });
    let Some(file) = v.as_object_mut().and_then(|o| o.remove("_imageFile")) else { return json!([text(&v)]) };
    let Some(path) = file.as_str() else { return json!([text(&v)]) };
    match std::fs::read(path) {
        Ok(bytes) => {
            let _ = std::fs::remove_file(path);
            let mime = if path.ends_with(".png") { "image/png" } else { "image/jpeg" };
            json!([{ "type": "image", "data": base64(&bytes), "mimeType": mime }, text(&v)])
        }
        Err(e) => {
            v["imageError"] = json!(format!("Couldn't read the frame: {e}"));
            json!([text(&v)])
        }
    }
}

/// 표준 base64 (MCP 그림 내용용 — 이것 하나 때문에 의존성을 늘리지 않는다)
fn base64(bytes: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= c.len() { T[(n >> (18 - 6 * i)) as usize & 63] as char } else { '=' });
        }
    }
    out
}

/// 도구 호출 하나를 앱에 넘긴다 (호출마다 새 연결 — 그 사이 앱을 다시 켜도 괜찮다)
fn call_app(tool: &str, args: &Value) -> Reply {
    let path = socket_path().ok_or("HOME isn't set.")?;
    let mut stream = connect_or_launch(&path)?;
    writeln!(stream, "{}", json!({ "tool": tool, "args": args })).map_err(|e| e.to_string())?;
    let mut line = String::new();
    BufReader::new(&stream).read_line(&mut line).map_err(|e| e.to_string())?;
    let resp: Value = serde_json::from_str(&line).map_err(|_| "Dadumi closed the connection (did it quit?).".to_string())?;
    if resp["ok"] == true {
        Ok(resp["result"].clone())
    } else {
        Err(resp["error"].as_str().unwrap_or("Failed.").to_string())
    }
}

/// 이 실행 파일이 들어 있는 .app (개발 중 `cargo run`이면 없음)
fn app_bundle() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?.canonicalize().ok()?;
    exe.ancestors().find(|p| p.extension().is_some_and(|e| e == "app")).map(Path::to_path_buf)
}

/// 앱이 듣고 있으면 붙고, 꺼져 있으면 켜서 소켓이 열릴 때까지(최대 1분) 기다린다
fn connect_or_launch(path: &Path) -> Result<UnixStream, String> {
    if let Ok(s) = UnixStream::connect(path) {
        return Ok(s);
    }
    let app = app_bundle().ok_or("Dadumi isn't running. Open it and try again.")?;
    // 소켓 위치를 바꿔 쓰는 중이면(개발 빌드) 켜는 앱도 같은 소켓을 쓰게 넘긴다
    let mut open = std::process::Command::new("/usr/bin/open");
    if let Some(sock) = std::env::var_os("DADUMI_MCP_SOCKET").filter(|p| !p.is_empty()) {
        let mut kv = std::ffi::OsString::from("DADUMI_MCP_SOCKET=");
        kv.push(sock);
        open.arg("--env").arg(kv);
    }
    let launched = open.arg(&app).status().map_err(|e| e.to_string())?;
    if !launched.success() {
        return Err(format!("Couldn't open {}.", app.display()));
    }
    let until = Instant::now() + Duration::from_secs(60);
    while Instant::now() < until {
        std::thread::sleep(Duration::from_millis(300));
        if let Ok(s) = UnixStream::connect(path) {
            return Ok(s);
        }
    }
    Err("Dadumi didn't start within a minute.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    #[test]
    fn tools_have_unique_names_and_object_schemas() {
        let ts = tools();
        let ts = ts.as_array().unwrap();
        let mut names: Vec<&str> = ts.iter().map(|t| t["name"].as_str().unwrap()).collect();
        assert!(ts.iter().all(|t| t["inputSchema"]["type"] == "object" && t["description"].as_str().is_some_and(|d| !d.is_empty())));
        names.sort();
        let n = names.len();
        names.dedup();
        assert_eq!(names.len(), n);
        assert!(known_tool("get_status") && !known_tool("rm_rf"));
        // 읽기 도구만 readOnly, 버리거나 덮어쓰는 도구는 destructive
        let hint = |n: &str, h: &str| ts.iter().find(|t| t["name"] == n).unwrap()["annotations"][h] == true;
        assert!(hint("get_queue", "readOnlyHint") && !hint("enqueue", "readOnlyHint"));
        assert!(hint("open_project", "destructiveHint") && hint("cancel_job", "destructiveHint") && !hint("add_files", "destructiveHint"));
    }

    #[test]
    fn initialize_lists_tools_and_ignores_notifications() {
        let mut never = |_: &str, _: &Value| -> Reply { panic!("must not reach the app") };
        let init = handle_rpc(&json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-03-26" } }), &mut never).unwrap();
        assert_eq!(init["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(init["result"]["serverInfo"]["name"], "dadumi");
        let unknown = handle_rpc(&json!({ "jsonrpc": "2.0", "id": 2, "method": "initialize", "params": { "protocolVersion": "1999-01-01" } }), &mut never).unwrap();
        assert_eq!(unknown["result"]["protocolVersion"], PROTOCOL_VERSIONS[0]);
        assert!(handle_rpc(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }), &mut never).is_none());
        let list = handle_rpc(&json!({ "jsonrpc": "2.0", "id": "a", "method": "tools/list" }), &mut never).unwrap();
        assert_eq!(list["id"], "a");
        assert!(list["result"]["tools"].as_array().unwrap().len() >= 19);
        let missing = handle_rpc(&json!({ "jsonrpc": "2.0", "id": 3, "method": "resources/list" }), &mut never).unwrap();
        assert_eq!(missing["error"]["code"], -32601);
        let bad_tool = handle_rpc(&json!({ "jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": { "name": "rm_rf" } }), &mut never).unwrap();
        assert_eq!(bad_tool["error"]["code"], -32602);
    }

    #[test]
    fn tool_calls_go_to_the_app_and_errors_come_back_as_tool_errors() {
        let mut seen = vec![];
        let mut app = |name: &str, args: &Value| -> Reply {
            seen.push((name.to_string(), args.clone()));
            if name == "save_project" { Err("Never saved.".into()) } else { Ok(json!({ "paused": false })) }
        };
        let r = handle_rpc(&json!({ "jsonrpc": "2.0", "id": 5, "method": "tools/call", "params": { "name": "start_encoding" } }), &mut app).unwrap();
        assert_eq!(r["result"]["isError"], false);
        assert!(r["result"]["content"][0]["text"].as_str().unwrap().contains("\"paused\": false"));
        let r = handle_rpc(&json!({ "jsonrpc": "2.0", "id": 6, "method": "tools/call", "params": { "name": "save_project", "arguments": { "path": "/x" } } }), &mut app).unwrap();
        assert_eq!(r["result"]["isError"], true);
        assert_eq!(r["result"]["content"][0]["text"], "Never saved.");
        assert_eq!(seen, vec![("start_encoding".into(), json!({})), ("save_project".into(), json!({ "path": "/x" }))]);
    }

    #[test]
    fn base64_matches_the_standard() {
        assert_eq!(base64(b""), "");
        assert_eq!(base64(b"f"), "Zg==");
        assert_eq!(base64(b"fo"), "Zm8=");
        assert_eq!(base64(b"foo"), "Zm9v");
        assert_eq!(base64(b"foobar"), "Zm9vYmFy");
        assert_eq!(base64(&[0xff, 0xfe, 0x00, 0x01]), "//4AAQ==");
    }

    #[test]
    fn frame_results_become_image_content() {
        let path = std::env::temp_dir().join(format!("dadumi-mcp-frame-{}.jpg", std::process::id()));
        std::fs::write(&path, [0xff, 0xd8, 0xff]).unwrap();
        let c = tool_content(json!({ "_imageFile": path.to_string_lossy(), "time": 3.5 }));
        assert_eq!(c[0]["type"], "image");
        assert_eq!(c[0]["mimeType"], "image/jpeg");
        assert_eq!(c[0]["data"], "/9j/");
        assert!(c[1]["text"].as_str().unwrap().contains("3.5") && !c[1]["text"].as_str().unwrap().contains("_imageFile"));
        assert!(!path.exists(), "the frame file is removed after reading");
        // 그림을 못 읽으면 글로 알린다
        let c = tool_content(json!({ "_imageFile": "/nonexistent/x.jpg" }));
        assert_eq!(c.as_array().unwrap().len(), 1);
        assert!(c[0]["text"].as_str().unwrap().contains("imageError"));
        // 보통 결과는 글 하나
        assert_eq!(tool_content(json!({ "a": 1 }))[0]["type"], "text");
    }

    #[test]
    fn socket_lines_answer_each_request() {
        let input = "{\"tool\":\"get_queue\"}\n\nnot json\n{\"tool\":\"nope\"}\n{\"tool\":\"cancel_job\",\"args\":{\"id\":\"j1\"}}\n";
        let mut out = Vec::new();
        serve_lines(input.as_bytes(), &mut out, |t, a| if t == "cancel_job" { Err(format!("no {}", a["id"].as_str().unwrap())) } else { Ok(json!([])) });
        let lines: Vec<Value> = String::from_utf8(out).unwrap().lines().map(|l| serde_json::from_str(l).unwrap()).collect();
        assert_eq!(lines.len(), 4);
        assert_eq!(lines[0], json!({ "ok": true, "result": [] }));
        assert_eq!(lines[1]["ok"], false);
        assert_eq!(lines[2]["error"], "Unknown tool.");
        assert_eq!(lines[3], json!({ "ok": false, "error": "no j1" }));
    }

    #[test]
    fn hub_waits_for_the_screen_and_matches_replies() {
        let hub = Arc::new(McpHub::default());
        // 화면이 준비되지 않았으면 기다리다 포기한다
        let r = hub.call(|_| Ok(()), "get_status", json!({}), Duration::from_millis(10), Duration::from_secs(1));
        assert!(r.unwrap_err().contains("isn't ready"));
        hub.set_ready();
        // 화면이 다른 스레드에서 답한다
        let h = hub.clone();
        let r = hub.call(
            move |payload| {
                let id = payload["id"].as_u64().unwrap();
                assert_eq!(payload["tool"], "get_queue");
                std::thread::spawn(move || h.reply(id, Ok(json!({ "jobs": [] }))));
                Ok(())
            },
            "get_queue",
            json!({}),
            Duration::from_secs(1),
            Duration::from_secs(5),
        );
        assert_eq!(r.unwrap(), json!({ "jobs": [] }));
        // 답이 없으면 시간 제한
        let r = hub.call(|_| Ok(()), "get_status", json!({}), Duration::from_secs(1), Duration::from_millis(20));
        assert!(r.unwrap_err().contains("didn't answer"));
        assert!(hub.pending.lock_safe().is_empty());
        // 늦게 온 답은 버린다
        hub.reply(999, Ok(json!(1)));
    }

    #[test]
    fn socket_round_trip_through_bind() {
        let dir = std::env::temp_dir().join(format!("dadumi-mcp-{}", std::process::id()));
        let path = dir.join("mcp.sock");
        let listener = bind(&path).unwrap();
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        // 이미 듣고 있으면 두 번째는 열지 않는다
        assert!(bind(&path).is_err());
        // 두 번째 bind가 확인차 붙었다 끊은 연결도 받으므로 둘을 받는다
        let t = std::thread::spawn(move || {
            for s in listener.incoming().take(2) {
                let s = s.unwrap();
                serve_lines(s.try_clone().unwrap(), s, |t, _| Ok(json!(t)));
            }
        });
        let mut c = UnixStream::connect(&path).unwrap();
        writeln!(c, "{}", json!({ "tool": "get_status" })).unwrap();
        let mut line = String::new();
        BufReader::new(&c).read_line(&mut line).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&line).unwrap(), json!({ "ok": true, "result": "get_status" }));
        drop(c);
        t.join().unwrap();
        let _ = std::fs::remove_dir_all(dir);
    }
}
