// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // AI 에이전트가 MCP 서버로 실행할 때 (docs/agents.md)
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        std::process::exit(dadumi_lib::mcp_bridge());
    }
    // 진단 정보 zip 만들기 (창 없이, docs/stability-plan.md 2단계)
    if std::env::args().nth(1).as_deref() == Some("--export-diagnostics") {
        let Some(path) = std::env::args().nth(2) else {
            eprintln!("사용법: dadumi --export-diagnostics <파일.zip>");
            std::process::exit(2);
        };
        std::process::exit(dadumi_lib::export_diagnostics_cli(&path));
    }
    dadumi_lib::run()
}
