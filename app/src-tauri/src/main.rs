// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // AI 에이전트가 MCP 서버로 실행할 때 (docs/agents.md)
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        std::process::exit(dadumi_lib::mcp_bridge());
    }
    dadumi_lib::run()
}
