//! The app's side of the AI server (see mcp.rs).
//!
//! The app listens on a port on this computer only (127.0.0.1), and writes the port and a random key to
//! ~/.filebench/bridge.json. The AI server (`sheetring.exe --mcp`, started by an AI app) reads that file,
//! connects, and sends one request per connection as a line of JSON. The app passes it to the page,
//! which runs the tool, saves the results and answers through `bridge_reply`.
//!
//! Nothing here goes online. A web page can't use it: it doesn't know the key, and the key is checked first.

use std::collections::HashMap;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Default)]
pub struct Bridge {
    pending: Mutex<HashMap<u64, mpsc::Sender<String>>>,
    next: AtomicU64,
    /// set once the page is listening for requests
    ready: AtomicBool,
    /// when the last request came, so a copy started only for AI apps can close itself when idle
    last: Mutex<Option<Instant>>,
}

/// A long random key, from the random keys the standard library gives each hasher.
pub fn new_key() -> String {
    (0..4)
        .map(|i| {
            let mut h = std::collections::hash_map::RandomState::new().build_hasher();
            h.write_u64(i);
            h.write_u128(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
            format!("{:016x}", h.finish())
        })
        .collect()
}

pub fn info_path() -> std::path::PathBuf {
    crate::ring_home().join("bridge.json")
}

/// Start listening, and say where in ~/.filebench/bridge.json.
pub fn start(app: &AppHandle) {
    app.manage(Bridge::default());
    let Ok(listener) = TcpListener::bind("127.0.0.1:0") else { return };
    let Ok(addr) = listener.local_addr() else { return };
    let key = new_key();
    let info = json!({ "port": addr.port(), "key": key, "pid": std::process::id() });
    let _ = std::fs::create_dir_all(crate::ring_home());
    let _ = std::fs::write(info_path(), info.to_string());

    let app = app.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let (app, key) = (app.clone(), key.clone());
            std::thread::spawn(move || {
                let _ = serve(&app, &key, stream);
            });
        }
    });
}

fn serve(app: &AppHandle, key: &str, mut stream: TcpStream) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(10)))?;
    let mut line = String::new();
    BufReader::new(&stream).take_line(&mut line)?;
    let answer = handle(app, key, &line);
    stream.write_all(answer.as_bytes())?;
    stream.write_all(b"\n")
}

trait TakeLine {
    fn take_line(&mut self, buf: &mut String) -> std::io::Result<usize>;
}
impl<R: BufRead> TakeLine for R {
    /// read one line, but no more than 1 MB of it
    fn take_line(&mut self, buf: &mut String) -> std::io::Result<usize> {
        use std::io::Read;
        self.by_ref().take(1 << 20).read_line(buf)
    }
}

fn fail(msg: &str) -> String {
    json!({ "ok": false, "error": msg }).to_string()
}

fn handle(app: &AppHandle, key: &str, line: &str) -> String {
    let Ok(req) = serde_json::from_str::<Value>(line) else { return fail("not a request") };
    if req.get("key").and_then(Value::as_str) != Some(key) {
        return fail("wrong key");
    }
    let state = app.state::<Bridge>();
    *state.last.lock().unwrap() = Some(Instant::now());

    // the page may still be loading if the app has only just started
    let t0 = Instant::now();
    while !state.ready.load(Ordering::SeqCst) {
        if t0.elapsed() > Duration::from_secs(30) {
            return fail("Sheetring didn't finish starting");
        }
        std::thread::sleep(Duration::from_millis(100));
    }

    let id = state.next.fetch_add(1, Ordering::SeqCst) + 1;
    let (tx, rx) = mpsc::channel();
    state.pending.lock().unwrap().insert(id, tx);
    let sent = app.emit("bridge", json!({ "id": id, "method": req["method"], "params": req["params"] }));
    // a long video can take a while; give up after two hours
    let answer = match sent {
        Ok(()) => rx.recv_timeout(Duration::from_secs(2 * 3600)).unwrap_or_else(|_| fail("the tool took too long")),
        Err(e) => fail(&e.to_string()),
    };
    state.pending.lock().unwrap().remove(&id);
    *state.last.lock().unwrap() = Some(Instant::now());
    answer
}

/// The page is listening.
#[tauri::command]
pub fn bridge_ready(state: tauri::State<'_, Bridge>) {
    state.ready.store(true, Ordering::SeqCst);
}

/// The page's answer to request `id`, as JSON text.
#[tauri::command]
pub fn bridge_reply(state: tauri::State<'_, Bridge>, id: u64, answer: String) {
    if let Some(tx) = state.pending.lock().unwrap().remove(&id) {
        let _ = tx.send(answer);
    }
}

/// A copy started only for AI apps has no window showing. It closes after `idle` without requests.
pub fn close_when_idle(app: &AppHandle, idle: Duration) {
    let app = app.clone();
    std::thread::spawn(move || {
        let start = Instant::now();
        loop {
            std::thread::sleep(Duration::from_secs(30));
            let shown = app.get_webview_window("main").and_then(|w| w.is_visible().ok()).unwrap_or(false);
            if shown {
                return; // someone opened the window: it's an ordinary app now
            }
            let state = app.state::<Bridge>();
            let busy = !state.pending.lock().unwrap().is_empty();
            let last = state.last.lock().unwrap().unwrap_or(start);
            if !busy && last.elapsed() > idle {
                app.exit(0);
                return;
            }
        }
    });
}
