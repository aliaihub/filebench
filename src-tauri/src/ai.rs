//! AI on this computer: the model manager and the engine that runs models.
//!
//! Nothing here downloads by itself. The page asks the person first, naming the file, its size, where it
//! comes from and its licence; only then does it call `ai_download`. Files are pinned: each has a fixed
//! address and a SHA-256 checksum, and a file whose checksum doesn't match is deleted, never used.
//!
//! The engine is llama.cpp's `llama-server` (MIT licence), the Vulkan build, which uses any graphics card
//! (NVIDIA, AMD or Intel) and falls back to the processor. It listens on 127.0.0.1 only, and is stopped
//! with the app (a Windows job object makes sure of that even if the app crashes).
//!
//! Everything lives in ~/.filebench/ai, which copies of Sheetring started by AI apps can see too.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Copy, Serialize)]
pub struct Item {
    pub id: &'static str,
    /// "engine" or "model"
    pub kind: &'static str,
    pub name: &'static str,
    pub about: &'static str,
    pub size: u64,
    #[serde(skip)]
    pub sha256: &'static str,
    #[serde(skip)]
    pub url: &'static str,
    /// the file name in ~/.filebench/ai
    #[serde(skip)]
    pub file: &'static str,
    pub license: &'static str,
    pub source: &'static str,
    /// graphics memory it wants to run fully on the graphics card, in GB
    pub vram_gb: f32,
    /// memory it wants on the processor alone, in GB
    pub ram_gb: f32,
}

pub const ENGINE_BUILD: &str = "b13514";

pub const CATALOGUE: &[Item] = &[
    Item {
        id: "engine",
        kind: "engine",
        name: "AI engine (llama.cpp)",
        about: "Runs the models. Uses your graphics card when there is one, otherwise the processor.",
        size: 31_041_595,
        sha256: "6fb135de1e70a554996546ff3deb6425478898df1be80c1e80a62efc263eb774",
        url: "https://github.com/ggml-org/llama.cpp/releases/download/b13514/llama-b13514-bin-win-vulkan-x64.zip",
        file: "llama-b13514-bin-win-vulkan-x64.zip",
        license: "MIT",
        source: "github.com/ggml-org/llama.cpp",
        vram_gb: 0.0,
        ram_gb: 0.0,
    },
    Item {
        id: "qwen3-1.7b",
        kind: "model",
        name: "Qwen3 1.7B (small)",
        about: "Quick and light. Fine for sorting, short summaries and simple questions, on almost any computer.",
        size: 1_107_409_472,
        sha256: "b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897",
        url: "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf",
        file: "Qwen3-1.7B-Q4_K_M.gguf",
        license: "Apache 2.0",
        source: "huggingface.co/unsloth/Qwen3-1.7B-GGUF",
        vram_gb: 2.0,
        ram_gb: 4.0,
    },
    Item {
        id: "qwen3-4b",
        kind: "model",
        name: "Qwen3 4B Instruct",
        about: "The best balance. Reads letters and forms well, answers questions about your documents, and runs on most laptops.",
        size: 2_497_281_120,
        sha256: "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597",
        url: "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
        file: "Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
        license: "Apache 2.0",
        source: "huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF",
        vram_gb: 4.0,
        ram_gb: 8.0,
    },
    Item {
        id: "qwen3-8b",
        kind: "model",
        name: "Qwen3 8B (large)",
        about: "The most careful answers. Best with a graphics card that has 8 GB of memory or more; slow on the processor alone.",
        size: 5_027_784_512,
        sha256: "120307ba529eb2439d6c430d94104dabd578497bc7bfe7e322b5d9933b449bd4",
        url: "https://huggingface.co/unsloth/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf",
        file: "Qwen3-8B-Q4_K_M.gguf",
        license: "Apache 2.0",
        source: "huggingface.co/unsloth/Qwen3-8B-GGUF",
        vram_gb: 6.5,
        ram_gb: 12.0,
    },
];

fn item(id: &str) -> Result<&'static Item, String> {
    CATALOGUE.iter().find(|i| i.id == id).ok_or_else(|| format!("EINVAL: there's no {id} to download"))
}

pub fn dir() -> PathBuf {
    crate::ring_home().join("ai")
}
fn engine_dir() -> PathBuf {
    dir().join(format!("engine-{ENGINE_BUILD}"))
}
fn engine_exe() -> PathBuf {
    engine_dir().join("llama-server.exe")
}
fn installed(i: &Item) -> bool {
    if i.kind == "engine" {
        engine_exe().exists()
    } else {
        dir().join(i.file).exists()
    }
}
fn part(i: &Item) -> PathBuf {
    dir().join(format!("{}.part", i.file))
}

// ---------- state ----------

struct Server {
    child: Child,
    port: u16,
    model: &'static str,
    /// the engine answers only requests that carry this key, so web pages and other programs can't use it
    key: String,
}

#[derive(Default)]
pub struct Ai {
    downloads: Mutex<HashMap<String, Arc<AtomicBool>>>,
    server: Mutex<Option<Server>>,
    /// what `llama-server --list-devices` said, once the engine is installed
    devices: Mutex<Option<Vec<Device>>>,
    #[cfg(windows)]
    job: Mutex<Option<isize>>,
}

#[derive(Clone, Serialize)]
pub struct Device {
    pub name: String,
    pub memory_mb: u64,
}

pub fn init(app: &AppHandle) {
    app.manage(Ai::default());
}

// ---------- what's here ----------

fn memory_gb() -> f32 {
    #[cfg(windows)]
    unsafe {
        use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        let mut m = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        if GlobalMemoryStatusEx(&mut m).is_ok() {
            return m.ullTotalPhys as f32 / (1u64 << 30) as f32;
        }
    }
    0.0
}

/// Lines like "  Vulkan0: NVIDIA GeForce RTX 4060 Laptop GPU (8188 MiB, 7468 MiB free)".
pub fn parse_devices(out: &str) -> Vec<Device> {
    out.lines()
        .filter_map(|l| {
            let l = l.trim();
            let (tag, rest) = l.split_once(": ")?;
            if !tag.starts_with("Vulkan") && !tag.starts_with("CUDA") {
                return None;
            }
            let (name, mem) = rest.rsplit_once(" (")?;
            let mb = mem.split_whitespace().next()?.parse().ok()?;
            Some(Device { name: name.trim().to_string(), memory_mb: mb })
        })
        .collect()
}

fn devices(state: &Ai) -> Option<Vec<Device>> {
    if let Some(d) = state.devices.lock().unwrap().clone() {
        return Some(d);
    }
    if !engine_exe().exists() {
        return None;
    }
    let out = crate::quiet(Command::new(engine_exe()).arg("--list-devices").current_dir(engine_dir())).output().ok()?;
    let text = String::from_utf8_lossy(&out.stdout).into_owned() + &String::from_utf8_lossy(&out.stderr);
    let d = parse_devices(&text);
    *state.devices.lock().unwrap() = Some(d.clone());
    Some(d)
}

fn chosen() -> Option<String> {
    std::fs::read_to_string(dir().join("chosen.txt")).ok().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

#[tauri::command]
pub async fn ai_status(app: AppHandle) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Ai>();
        let downloading: Vec<String> = state.downloads.lock().unwrap().keys().cloned().collect();
        let items: Vec<Value> = CATALOGUE
            .iter()
            .map(|i| {
                let mut v = serde_json::to_value(i).unwrap();
                v["installed"] = json!(installed(i));
                v["partial"] = json!(std::fs::metadata(part(i)).map(|m| m.len()).unwrap_or(0));
                v["downloading"] = json!(downloading.iter().any(|d| d == i.id));
                v
            })
            .collect();
        let running = state.server.lock().unwrap().as_ref().map(|s| s.model);
        json!({
            "dir": crate::plain(dir()),
            "items": items,
            "running": running,
            "chosen": chosen(),
            "memory_gb": memory_gb(),
            "devices": devices(&state),
        })
    })
    .await
    .unwrap_or(json!({}))
}

// ---------- downloading ----------

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn sha256_file(path: &Path) -> std::io::Result<String> {
    use sha2::{Digest, Sha256};
    use std::io::Read;
    let mut f = std::fs::File::open(path)?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        let n = f.read(&mut buf)?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
    }
    Ok(hex(&h.finalize()))
}

fn tls() {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        #[allow(deprecated)] // the same provider the updater installs
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
}

/// For talking to the engine on this computer.
fn local() -> Result<reqwest::Client, String> {
    tls();
    reqwest::Client::builder().no_proxy().build().map_err(|e| e.to_string())
}

pub fn client() -> Result<reqwest::Client, String> {
    tls();
    reqwest::Client::builder()
        .user_agent(concat!("Sheetring/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())
}

/// Download `url` to `dest`, carrying on from `dest.part` if an earlier try stopped. `progress` gets
/// (bytes so far, total). The finished file must have `size` bytes and the SHA-256 `sha`.
pub async fn fetch(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    size: u64,
    sha: &str,
    cancel: &AtomicBool,
    mut progress: impl FnMut(u64, u64),
) -> Result<(), String> {
    use futures_util::StreamExt;
    use std::io::Write;
    let tmp = PathBuf::from(format!("{}.part", dest.display()));
    let mut have = std::fs::metadata(&tmp).map(|m| m.len()).unwrap_or(0);
    if have > size {
        let _ = std::fs::remove_file(&tmp);
        have = 0;
    }
    if have < size {
        let mut req = client.get(url);
        if have > 0 {
            req = req.header(reqwest::header::RANGE, format!("bytes={have}-"));
        }
        let res = req.send().await.map_err(|e| format!("Couldn't connect: {e}"))?;
        let status = res.status();
        if !status.is_success() {
            return Err(format!("The server said {status}."));
        }
        // a server that ignores the range sends the whole file again
        let resumed = status == reqwest::StatusCode::PARTIAL_CONTENT;
        if !resumed {
            have = 0;
        }
        let mut f = std::fs::OpenOptions::new().create(true).write(true).append(resumed).truncate(!resumed).open(&tmp).map_err(crate::err)?;
        let mut body = res.bytes_stream();
        let mut last = Instant::now();
        progress(have, size);
        while let Some(chunk) = body.next().await {
            if cancel.load(Ordering::SeqCst) {
                return Err("cancelled".into());
            }
            let chunk = chunk.map_err(|e| format!("The download stopped: {e}. Try again to carry on from here."))?;
            f.write_all(&chunk).map_err(crate::err)?;
            have += chunk.len() as u64;
            if have > size {
                drop(f);
                let _ = std::fs::remove_file(&tmp);
                return Err("The file is bigger than expected, so it was deleted.".into());
            }
            if last.elapsed() > Duration::from_millis(250) {
                progress(have, size);
                last = Instant::now();
            }
        }
        f.flush().map_err(crate::err)?;
        progress(have, size);
        if have != size {
            return Err("The download stopped early. Try again to carry on from here.".into());
        }
    }
    let tmp2 = tmp.clone();
    let got = tauri::async_runtime::spawn_blocking(move || sha256_file(&tmp2)).await.map_err(|e| e.to_string())?.map_err(crate::err)?;
    if !got.eq_ignore_ascii_case(sha) {
        let _ = std::fs::remove_file(&tmp);
        return Err("The downloaded file didn't match its checksum, so it was deleted. Try again.".into());
    }
    std::fs::rename(&tmp, dest).map_err(crate::err)
}

/// Download one item, after the person said yes in the page. Progress arrives as "ai-progress" events.
#[tauri::command]
pub async fn ai_download(app: AppHandle, id: String) -> Result<(), String> {
    let i = item(&id)?;
    if installed(i) {
        return Ok(());
    }
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let state = app.state::<Ai>();
        let mut d = state.downloads.lock().unwrap();
        if d.contains_key(&id) {
            return Err("It's already downloading.".into());
        }
        d.insert(id.clone(), cancel.clone());
    }
    let result = async {
        std::fs::create_dir_all(dir()).map_err(crate::err)?;
        let client = client()?;
        let dest = dir().join(i.file);
        let app2 = app.clone();
        fetch(&client, i.url, &dest, i.size, i.sha256, &cancel, |done, total| {
            let _ = app2.emit("ai-progress", json!({ "id": i.id, "done": done, "total": total }));
        })
        .await?;
        if i.kind == "engine" {
            let _ = app.emit("ai-progress", json!({ "id": i.id, "stage": "unpacking" }));
            unpack_engine(&dest)?;
            app.state::<Ai>().devices.lock().unwrap().take();
        }
        Ok::<(), String>(())
    }
    .await;
    app.state::<Ai>().downloads.lock().unwrap().remove(&id);
    result
}

/// The engine comes as a ZIP; Windows' own tar.exe unpacks it.
fn unpack_engine(zip: &Path) -> Result<(), String> {
    let to = engine_dir();
    let _ = std::fs::remove_dir_all(&to);
    std::fs::create_dir_all(&to).map_err(crate::err)?;
    let tar = std::env::var_os("WINDIR").map(|w| PathBuf::from(w).join("System32").join("tar.exe")).unwrap_or_else(|| "tar".into());
    let ok = crate::quiet(Command::new(tar).arg("-xf").arg(zip).arg("-C").arg(&to)).status().map_err(crate::err)?.success();
    let _ = std::fs::remove_file(zip);
    if !ok || !engine_exe().exists() {
        let _ = std::fs::remove_dir_all(&to);
        return Err("Couldn't unpack the AI engine. Try again.".into());
    }
    Ok(())
}

#[tauri::command]
pub fn ai_cancel(app: AppHandle, id: String) {
    if let Some(c) = app.state::<Ai>().downloads.lock().unwrap().get(&id) {
        c.store(true, Ordering::SeqCst);
    }
}

/// Delete a model or the engine, and any half-finished download of it.
#[tauri::command]
pub fn ai_remove(app: AppHandle, id: String) -> Result<(), String> {
    let i = item(&id)?;
    let state = app.state::<Ai>();
    let using = state.server.lock().unwrap().as_ref().map_or(false, |s| i.kind == "engine" || s.model == i.id);
    if using {
        stop(&state);
    }
    let _ = std::fs::remove_file(part(i));
    if i.kind == "engine" {
        state.devices.lock().unwrap().take();
        let _ = std::fs::remove_file(dir().join(i.file));
        if engine_dir().exists() {
            std::fs::remove_dir_all(engine_dir()).map_err(crate::err)?;
        }
    } else if dir().join(i.file).exists() {
        std::fs::remove_file(dir().join(i.file)).map_err(crate::err)?;
    }
    if chosen().as_deref() == Some(i.id) {
        let _ = std::fs::remove_file(dir().join("chosen.txt"));
    }
    Ok(())
}

// ---------- running a model ----------

/// Put the engine in a job that Windows closes, killing the engine, when the app goes away for any reason.
#[cfg(windows)]
fn tie_to_app(state: &Ai, child: &Child) {
    use std::os::windows::io::AsRawHandle;
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::JobObjects::*;
    unsafe {
        let mut job = state.job.lock().unwrap();
        if job.is_none() {
            if let Ok(h) = CreateJobObjectW(None, None) {
                let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
                info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                let _ = SetInformationJobObject(
                    h,
                    JobObjectExtendedLimitInformation,
                    &info as *const _ as *const _,
                    std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                );
                *job = Some(h.0 as isize);
            }
        }
        if let Some(h) = *job {
            let _ = AssignProcessToJobObject(HANDLE(h as *mut _), HANDLE(child.as_raw_handle()));
        }
    }
}

fn stop(state: &Ai) {
    if let Some(mut s) = state.server.lock().unwrap().take() {
        let _ = s.child.kill();
        let _ = s.child.wait();
    }
}

pub fn stop_all(app: &AppHandle) {
    if let Some(state) = app.try_state::<Ai>() {
        stop(&state);
    }
}

fn free_port() -> Result<u16, String> {
    let l = std::net::TcpListener::bind("127.0.0.1:0").map_err(crate::err)?;
    Ok(l.local_addr().map_err(crate::err)?.port())
}

/// Start the engine with a model, unless it's already running with it. Returns the port.
async fn ensure(app: &AppHandle, id: &str) -> Result<(u16, String), String> {
    let i = item(id)?;
    if i.kind != "model" {
        return Err("EINVAL: that isn't a model".into());
    }
    if !engine_exe().exists() {
        return Err("ENOENT: the AI engine isn't downloaded yet".into());
    }
    if !installed(i) {
        return Err(format!("ENOENT: {} isn't downloaded yet", i.name));
    }
    let state = app.state::<Ai>();
    {
        let mut s = state.server.lock().unwrap();
        if let Some(cur) = s.as_mut() {
            if cur.model == i.id && cur.child.try_wait().ok().flatten().is_none() {
                return Ok((cur.port, cur.key.clone()));
            }
        }
    }
    stop(&state);
    let port = free_port()?;
    let key = crate::bridge::new_key();
    let log = std::fs::File::create(dir().join("engine.log")).map_err(crate::err)?;
    let mut cmd = Command::new(engine_exe());
    cmd.current_dir(engine_dir())
        .arg("-m")
        .arg(dir().join(i.file))
        .args(["--host", "127.0.0.1", "--port", &port.to_string()])
        // as many layers on the graphics card as fit; the rest stays on the processor
        .args(["-ngl", "999", "-c", "8192", "--jinja"])
        .args(["--api-key", &key])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(log);
    let child = crate::quiet(&mut cmd).spawn().map_err(|e| format!("Couldn't start the AI engine: {e}"))?;
    #[cfg(windows)]
    tie_to_app(&state, &child);
    *state.server.lock().unwrap() = Some(Server { child, port, model: i.id, key: key.clone() });
    let _ = std::fs::write(dir().join("chosen.txt"), i.id);

    // loading a model takes a few seconds; the engine says when it's ready
    let client = local()?;
    let t0 = Instant::now();
    loop {
        tokio_sleep(Duration::from_millis(400)).await;
        let exited = state.server.lock().unwrap().as_mut().map_or(true, |s| s.child.try_wait().ok().flatten().is_some());
        if exited {
            stop(&state);
            let tail = std::fs::read_to_string(dir().join("engine.log")).unwrap_or_default();
            let tail: Vec<&str> = tail.lines().rev().take(6).collect();
            return Err(format!("The AI engine stopped while loading {}. {}", i.name, tail.into_iter().rev().collect::<Vec<_>>().join(" ")));
        }
        if let Ok(r) = client.get(format!("http://127.0.0.1:{port}/health")).send().await {
            if r.status().is_success() {
                // the first answer is slow while the graphics card gets ready; do that now, not on the person's question
                let _ = client
                    .post(format!("http://127.0.0.1:{port}/v1/chat/completions"))
                    .bearer_auth(&key)
                    .json(&json!({ "messages": [{ "role": "user", "content": "Hi" }], "max_tokens": 1 }))
                    .send()
                    .await;
                return Ok((port, key));
            }
        }
        if t0.elapsed() > Duration::from_secs(180) {
            stop(&state);
            return Err(format!("{} took too long to load.", i.name));
        }
    }
}

async fn tokio_sleep(d: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(d)).await;
}

/// Load a model so it's ready (and remember it as the one to use).
#[tauri::command]
pub async fn ai_start(app: AppHandle, id: String) -> Result<(), String> {
    ensure(&app, &id).await.map(|_| ())
}

#[tauri::command]
pub fn ai_stop(app: AppHandle) {
    stop_all(&app);
}

/// The best model that's downloaded: the one chosen last, else the biggest that fits.
fn pick(state: &Ai) -> Option<&'static str> {
    if let Some(c) = chosen() {
        if let Ok(i) = item(&c) {
            if installed(i) {
                return Some(i.id);
            }
        }
    }
    let vram = devices(state).unwrap_or_default().iter().map(|d| d.memory_mb).max().unwrap_or(0) as f32 / 1024.0;
    let ram = memory_gb();
    let models: Vec<&Item> = CATALOGUE.iter().filter(|i| i.kind == "model" && installed(i)).collect();
    models
        .iter()
        .rev()
        .find(|i| i.vram_gb <= vram || i.ram_gb <= ram * 0.6)
        .or(models.first())
        .map(|i| i.id)
}

/// Remove a model's thinking out loud, if it does that.
pub fn clean(answer: &str) -> String {
    let mut s = answer.to_string();
    while let (Some(a), Some(b)) = (s.find("<think>"), s.find("</think>")) {
        if b < a {
            break;
        }
        s.replace_range(a..b + "</think>".len(), "");
    }
    s.trim().to_string()
}

/// Ask the model. `messages` are chat messages ({role, content}); `model` is optional.
#[tauri::command]
pub async fn ai_chat(app: AppHandle, messages: Vec<Value>, model: Option<String>, max_tokens: Option<u32>) -> Result<Value, String> {
    let id = match model {
        Some(m) => m,
        None => pick(&app.state::<Ai>()).ok_or("ENOENT: no AI model is downloaded yet")?.to_string(),
    };
    let (port, key) = ensure(&app, &id).await?;
    let client = local()?;
    let t0 = Instant::now();
    let res: Value = client
        .post(format!("http://127.0.0.1:{port}/v1/chat/completions"))
        .bearer_auth(&key)
        .json(&json!({
            "messages": messages,
            "max_tokens": max_tokens.unwrap_or(800),
            "temperature": 0.3,
            "chat_template_kwargs": { "enable_thinking": false }
        }))
        .send()
        .await
        .map_err(|e| format!("The AI engine didn't answer: {e}"))?
        .json()
        .await
        .map_err(|e| format!("The AI engine's answer couldn't be read: {e}"))?;
    if let Some(e) = res.get("error") {
        return Err(e["message"].as_str().unwrap_or("the AI engine refused").to_string());
    }
    let text = clean(res["choices"][0]["message"]["content"].as_str().unwrap_or(""));
    let tokens = res["usage"]["completion_tokens"].as_u64().unwrap_or(0);
    let secs = t0.elapsed().as_secs_f64();
    // the engine's own measure of how fast it wrote, without loading and reading the question
    let speed = res["timings"]["predicted_per_second"].as_f64().unwrap_or(0.0);
    Ok(json!({ "text": text, "model": id, "seconds": secs, "tokens": tokens, "tokens_per_second": speed }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_devices() {
        let out = "Available devices:\n  Vulkan0: NVIDIA GeForce RTX 5060 Laptop GPU (8188 MiB, 7468 MiB free)\n  Vulkan1: Intel(R) Graphics (16384 MiB, 16000 MiB free)\n";
        let d = parse_devices(out);
        assert_eq!(d.len(), 2);
        assert_eq!(d[0].name, "NVIDIA GeForce RTX 5060 Laptop GPU");
        assert_eq!(d[0].memory_mb, 8188);
        assert!(parse_devices("no devices").is_empty());
    }

    #[test]
    fn strips_thinking() {
        assert_eq!(clean("<think>hmm</think>\n\nThe answer."), "The answer.");
        assert_eq!(clean("Plain."), "Plain.");
    }

    /// A tiny web server on this computer that serves `data`, honouring Range, and can stop halfway.
    fn serve(data: Vec<u8>, cut_first_at: Option<usize>) -> String {
        use std::io::{Read, Write};
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        std::thread::spawn(move || {
            let mut first = true;
            for s in l.incoming() {
                let mut s = s.unwrap();
                let mut buf = [0u8; 4096];
                let n = s.read(&mut buf).unwrap();
                let req = String::from_utf8_lossy(&buf[..n]).to_string();
                let from = req.lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("range: bytes=").map(|r| r.trim_end_matches('-').parse::<usize>().unwrap())).unwrap_or(0);
                let body = &data[from..];
                let head = if from > 0 {
                    format!("HTTP/1.1 206 Partial Content\r\nContent-Length: {}\r\nContent-Range: bytes {}-{}/{}\r\nConnection: close\r\n\r\n", body.len(), from, data.len() - 1, data.len())
                } else {
                    format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len())
                };
                let _ = s.write_all(head.as_bytes());
                let send = if first { cut_first_at.map_or(body.len(), |c| c.min(body.len())) } else { body.len() };
                let _ = s.write_all(&body[..send]);
                first = false;
            }
        });
        format!("http://127.0.0.1:{port}/file")
    }

    #[test]
    fn downloads_resumes_and_checks() {
        use sha2::{Digest, Sha256};
        let data: Vec<u8> = (0..300_000u32).map(|i| (i * 7 % 251) as u8).collect();
        let sha = hex(&Sha256::digest(&data));
        let dir = std::env::temp_dir().join(format!("fb-dl-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let dest = dir.join("model.gguf");
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let c = client().unwrap();
        let no = AtomicBool::new(false);

        // the first try stops at 100 kB, the second carries on from there
        let url = serve(data.clone(), Some(100_000));
        let first = rt.block_on(fetch(&c, &url, &dest, data.len() as u64, &sha, &no, |_, _| {}));
        assert!(first.is_err());
        assert_eq!(std::fs::metadata(format!("{}.part", dest.display())).unwrap().len(), 100_000);
        let mut seen = 0;
        rt.block_on(fetch(&c, &url, &dest, data.len() as u64, &sha, &no, |d, _| seen = d)).unwrap();
        assert_eq!(seen, data.len() as u64);
        assert_eq!(std::fs::read(&dest).unwrap(), data);

        // a wrong checksum deletes the file
        let dest2 = dir.join("bad.gguf");
        let url2 = serve(data.clone(), None);
        let bad = rt.block_on(fetch(&c, &url2, &dest2, data.len() as u64, &"0".repeat(64), &no, |_, _| {}));
        assert!(bad.unwrap_err().contains("checksum"));
        assert!(!dest2.exists() && !std::path::Path::new(&format!("{}.part", dest2.display())).exists());

        // cancelling stops it and keeps the part for later
        let yes = AtomicBool::new(true);
        let dest3 = dir.join("cancel.gguf");
        let url3 = serve(data.clone(), None);
        assert_eq!(rt.block_on(fetch(&c, &url3, &dest3, data.len() as u64, &sha, &yes, |_, _| {})).unwrap_err(), "cancelled");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
