//! The AI server: `sheetring.exe --mcp`.
//!
//! AI apps (Claude, and others that speak MCP, the Model Context Protocol) start this and talk to it
//! over stdin and stdout. It doesn't run tools itself: the tools live in the app's pages, so it passes
//! each request to the Sheetring app through the bridge (see bridge.rs), starting the app hidden if it
//! isn't open. Everything stays on this computer.

use std::io::{BufRead, BufReader, Write};
use std::net::{SocketAddr, TcpStream};
use std::process::Command;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

const INSTRUCTIONS: &str = "Sheetring runs file tools on this computer: compress, convert, trim and crop video and audio; merge, split, sign and protect PDFs; shrink, resize, convert and clean up photos; read text in images and scans; sort documents into folders; plus text and developer utilities. Files are never uploaded. Give full paths to files on this computer. Results are saved to a folder (Downloads\\Sheetring unless you choose another) and their paths are returned. Call list_tools to find a tool and its options, then run_tool.";

fn tools() -> Value {
    // the app keeps a list of its tool ids by kind, so the model can see what exists without a call
    let catalogue = std::fs::read_to_string(crate::ring_home().join("mcp-tools.json"))
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.as_object().cloned())
        .map(|m| {
            m.iter()
                .map(|(kind, ids)| {
                    let ids: Vec<&str> = ids.as_array().map(|a| a.iter().filter_map(Value::as_str).collect()).unwrap_or_default();
                    format!("{kind}: {}", ids.join(", "))
                })
                .collect::<Vec<_>>()
                .join("\n")
        })
        .map(|c| format!("\n\nTool ids:\n{c}"))
        .unwrap_or_default();

    json!([
        {
            "name": "list_tools",
            "title": "Find Sheetring tools",
            "description": "Find Sheetring tools and their options. Filter by words (query) and/or by a file the tool must accept (file: a path or just a name like clip.mov). With up to 12 matches it includes every option, its type, default and allowed values.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "Words to look for, e.g. \"compress video\" or \"pdf password\"." },
                    "file": { "type": "string", "description": "A file the tool must accept, e.g. C:\\\\Users\\\\me\\\\clip.mov or photo.heic." }
                }
            },
            "annotations": { "readOnlyHint": true, "openWorldHint": false }
        },
        {
            "name": "run_tool",
            "title": "Run a Sheetring tool",
            "description": format!("Run a Sheetring tool on files (full paths) or on text, on this computer. File results are saved to save_to (default: the folder chosen in Sheetring, normally Downloads\\Sheetring; existing files are never overwritten) and their paths are returned, with any text the tool produced. Options you leave out keep their defaults; call list_tools to see them.{catalogue}"),
            "inputSchema": {
                "type": "object",
                "properties": {
                    "tool": { "type": "string", "description": "The tool id, e.g. compress-video." },
                    "files": { "type": "array", "items": { "type": "string" }, "description": "Full paths of the input files, for file tools." },
                    "text": { "type": "string", "description": "The input, for text and developer tools." },
                    "text2": { "type": "string", "description": "A second input, for tools that compare two texts." },
                    "options": { "type": "object", "description": "Option values by key, from list_tools.", "additionalProperties": true },
                    "save_to": { "type": "string", "description": "Folder to save results in. Default: the folder chosen in Sheetring, normally Downloads\\Sheetring." }
                },
                "required": ["tool"]
            },
            "annotations": { "readOnlyHint": false, "destructiveHint": false, "idempotentHint": false, "openWorldHint": false }
        }
    ])
}

// ---------- talking to the app ----------

fn bridge_info() -> Option<(u16, String)> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(crate::bridge::info_path()).ok()?).ok()?;
    Some((v["port"].as_u64()? as u16, v["key"].as_str()?.to_string()))
}

fn connect() -> Option<(TcpStream, String)> {
    let (port, key) = bridge_info()?;
    let s = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), Duration::from_millis(800)).ok()?;
    Some((s, key))
}

/// Connect to the app, starting it hidden if it isn't running.
fn connect_or_start() -> Result<(TcpStream, String), String> {
    if let Some(c) = connect() {
        return Ok(c);
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(crate::bridge::info_path());
    // the app must not get our stdin and stdout: it would hold the AI app's pipes open after we exit
    #[cfg(windows)]
    unsafe {
        use windows::Win32::Foundation::{SetHandleInformation, HANDLE_FLAGS, HANDLE_FLAG_INHERIT};
        use windows::Win32::System::Console::{GetStdHandle, STD_ERROR_HANDLE, STD_INPUT_HANDLE, STD_OUTPUT_HANDLE};
        for which in [STD_INPUT_HANDLE, STD_OUTPUT_HANDLE, STD_ERROR_HANDLE] {
            if let Ok(h) = GetStdHandle(which) {
                let _ = SetHandleInformation(h, HANDLE_FLAG_INHERIT.0, HANDLE_FLAGS(0));
            }
        }
    }
    let mut cmd = Command::new(exe);
    cmd.arg("--background");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0000_0008 | 0x0000_0200); // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
    }
    cmd.stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    cmd.spawn().map_err(|e| format!("Couldn't start Sheetring: {e}"))?;
    let t0 = Instant::now();
    while t0.elapsed() < Duration::from_secs(30) {
        std::thread::sleep(Duration::from_millis(300));
        if let Some(c) = connect() {
            return Ok(c);
        }
    }
    Err("Sheetring didn't start. Open it once from the Start menu, then try again.".into())
}

fn ask_app(method: &str, params: &Value) -> Result<Value, String> {
    let (mut s, key) = connect_or_start()?;
    let line = json!({ "key": key, "method": method, "params": params }).to_string();
    s.write_all(line.as_bytes()).and_then(|_| s.write_all(b"\n")).map_err(|e| e.to_string())?;
    let mut answer = String::new();
    BufReader::new(&s).read_line(&mut answer).map_err(|e| e.to_string())?;
    let v: Value = serde_json::from_str(&answer).map_err(|_| "Sheetring closed before answering".to_string())?;
    if v["ok"].as_bool() == Some(true) {
        Ok(v)
    } else {
        Err(v["error"].as_str().unwrap_or("something went wrong").to_string())
    }
}

/// The app answers with text for the model plus, for run_tool, the saved paths.
fn call_tool(name: &str, args: &Value) -> Value {
    let method = match name {
        "list_tools" => "list",
        "run_tool" => "run",
        _ => return json!({ "content": [{ "type": "text", "text": format!("Unknown tool {name}.") }], "isError": true }),
    };
    match ask_app(method, args) {
        Ok(v) => {
            let mut out = json!({ "content": [{ "type": "text", "text": v["text"].as_str().unwrap_or("") }], "isError": false });
            if let Some(data) = v.get("data") {
                out["structuredContent"] = data.clone();
            }
            out
        }
        Err(e) => json!({ "content": [{ "type": "text", "text": e }], "isError": true }),
    }
}

// ---------- the protocol ----------

fn answer(id: &Value, result: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

fn error(id: &Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

fn reply(req: &Value) -> Option<Value> {
    let id = req.get("id")?; // notifications get no reply
    let params = req.get("params").cloned().unwrap_or(json!({}));
    Some(match req["method"].as_str().unwrap_or("") {
        "initialize" => answer(
            id,
            json!({
                "protocolVersion": params["protocolVersion"].as_str().unwrap_or("2025-06-18"),
                "capabilities": { "tools": { "listChanged": false } },
                "serverInfo": { "name": "sheetring", "title": "Sheetring", "version": env!("CARGO_PKG_VERSION") },
                "instructions": INSTRUCTIONS
            }),
        ),
        "ping" => answer(id, json!({})),
        "tools/list" => answer(id, json!({ "tools": tools() })),
        "tools/call" => answer(id, call_tool(params["name"].as_str().unwrap_or(""), &params.get("arguments").cloned().unwrap_or(json!({})))),
        "resources/list" => answer(id, json!({ "resources": [] })),
        "prompts/list" => answer(id, json!({ "prompts": [] })),
        m => error(id, -32601, &format!("Sheetring doesn't know {m}")),
    })
}

pub fn run() {
    use std::sync::{Arc, Mutex};
    let out = Arc::new(Mutex::new(std::io::stdout()));
    let send = |out: &Arc<Mutex<std::io::Stdout>>, v: Value| {
        let mut o = out.lock().unwrap();
        let _ = writeln!(o, "{v}");
        let _ = o.flush();
    };
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        match serde_json::from_str::<Value>(&line) {
            // a tool can run for minutes: answer it on its own thread, so pings still get answers meanwhile
            Ok(req) if req["method"] == "tools/call" => {
                let out = out.clone();
                std::thread::spawn(move || {
                    if let Some(v) = reply(&req) {
                        send(&out, v);
                    }
                });
            }
            Ok(Value::Array(batch)) => {
                let all: Vec<Value> = batch.iter().filter_map(reply).collect();
                if !all.is_empty() {
                    send(&out, Value::Array(all));
                }
            }
            Ok(req) => {
                if let Some(v) = reply(&req) {
                    send(&out, v);
                }
            }
            Err(_) => send(&out, error(&Value::Null, -32700, "not JSON")),
        }
    }
}
