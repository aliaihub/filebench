// Sheetring as a standalone desktop app.
//
// The window shows the same pages as the Claude app (built into ../dist by scripts/build-web.mjs).
// This file gives those pages what the Claude app used to: reading and saving files, the home folder,
// "show in folder", and the drag ring. The only thing that goes online is the update check (see PRIVACY.md).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const NO_WINDOW: u32 = 0x0800_0000;
#[cfg(windows)]
const DETACHED: u32 = 0x0000_0008 | 0x0000_0200; // DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP

fn home() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_default()
}

/// The pages use "~/Downloads/..." for paths in the home folder.
fn expand(p: &str) -> PathBuf {
    if p == "~" {
        return home();
    }
    match p.strip_prefix("~/").or_else(|| p.strip_prefix("~\\")) {
        Some(rest) => home().join(rest),
        None => PathBuf::from(p),
    }
}

/// Errors read "ENOENT: ...", the way the pages expect them.
pub(crate) fn err(e: std::io::Error) -> String {
    let code = match e.kind() {
        ErrorKind::NotFound => "ENOENT",
        ErrorKind::PermissionDenied => "EACCES",
        ErrorKind::AlreadyExists => "EEXIST",
        ErrorKind::InvalidInput => "EINVAL",
        _ => "EIO",
    };
    format!("{code}: {e}")
}

pub(crate) fn plain(p: PathBuf) -> String {
    let s = p.to_string_lossy().into_owned();
    match s.strip_prefix(r"\\?\") {
        Some(rest) => rest.to_string(),
        None => s,
    }
}

/// Where the drag ring and its files live.
pub(crate) fn ring_home() -> PathBuf {
    home().join(".filebench")
}

pub(crate) fn quiet(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    cmd.creation_flags(NO_WINDOW);
    cmd
}

// ---------- files ----------

mod files;

#[tauri::command]
fn home_dir() -> String {
    plain(home())
}

#[tauri::command]
fn fs_exists(path: String) -> bool {
    expand(&path).exists()
}

#[tauri::command]
fn fs_read(path: String) -> Result<Response, String> {
    fs::read(expand(&path)).map(Response::new).map_err(err)
}

#[tauri::command]
fn fs_read_text(path: String) -> Result<String, String> {
    fs::read_to_string(expand(&path)).map_err(err)
}

#[tauri::command]
fn fs_write_text(path: String, text: String) -> Result<(), String> {
    fs::write(expand(&path), text).map_err(err)
}

/// The file's bytes arrive as the raw request body; its path comes in the x-path header.
#[tauri::command]
fn fs_write(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("EINVAL: expected the file's bytes".into());
    };
    let path = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or("EINVAL: missing the file path")?;
    let path = percent_encoding::percent_decode_str(path)
        .decode_utf8()
        .map_err(|e| format!("EINVAL: {e}"))?;
    fs::write(expand(&path), data).map_err(err)
}

#[tauri::command]
fn fs_mkdir(path: String) -> Result<(), String> {
    fs::create_dir_all(expand(&path)).map_err(err)
}

#[tauri::command]
fn fs_rm(path: String) -> Result<(), String> {
    let p = expand(&path);
    if p.is_dir() { fs::remove_dir_all(p) } else { fs::remove_file(p) }.map_err(err)
}

#[derive(serde::Serialize)]
struct Entry {
    path: String,
    name: String,
    size: u64,
    /// last changed, in milliseconds since 1970
    modified: u64,
}

impl Entry {
    fn new(item: &fs::DirEntry, meta: &fs::Metadata) -> Self {
        let modified = meta.modified().ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64).unwrap_or(0);
        Entry { path: plain(item.path()), name: item.file_name().to_string_lossy().into_owned(), size: meta.len(), modified }
    }
}

/// The files in a folder and the folders inside it, a few levels deep, so tools can find documents
/// without a file picker. Hidden folders, program folders and very large trees are skipped.
#[tauri::command]
fn fs_list(path: String, depth: Option<u32>, exts: Option<Vec<String>>) -> Result<Vec<Entry>, String> {
    const MAX: usize = 5000;
    const SKIP: [&str; 8] = ["node_modules", "appdata", "$recycle.bin", "windows", "program files", "program files (x86)", "target", ".git"];
    let exts: Vec<String> = exts.unwrap_or_default().iter().map(|e| e.trim_start_matches('.').to_lowercase()).collect();
    let root = expand(&path);
    if !root.is_dir() {
        return Err(format!("ENOENT: {} is not a folder", plain(root)));
    }
    let mut out = Vec::new();
    let mut todo = vec![(root, 0u32)];
    while let Some((dir, level)) = todo.pop() {
        let Ok(items) = fs::read_dir(&dir) else { continue };
        for item in items.flatten() {
            let name = item.file_name().to_string_lossy().to_string();
            let low = name.to_lowercase();
            let Ok(meta) = item.metadata() else { continue };
            if meta.is_dir() {
                if level < depth.unwrap_or(2) && !low.starts_with('.') && !SKIP.contains(&low.as_str()) {
                    todo.push((item.path(), level + 1));
                }
                continue;
            }
            let ext = low.rsplit('.').next().unwrap_or("");
            if !exts.is_empty() && !exts.iter().any(|e| e == ext) {
                continue;
            }
            out.push(Entry::new(&item, &meta));
            if out.len() >= MAX {
                return Ok(out);
            }
        }
    }
    Ok(out)
}

#[tauri::command]
fn fs_realpath(path: String) -> Result<String, String> {
    fs::canonicalize(expand(&path)).map(plain).map_err(err)
}

#[tauri::command]
fn show_in_folder(path: String) -> Result<(), String> {
    let p = expand(&path);
    #[cfg(windows)]
    let r = Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", p.display())).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg("-R").arg(&p).spawn();
    #[cfg(not(any(windows, target_os = "macos")))]
    let r = Command::new("xdg-open").arg(p.parent().unwrap_or(&p)).spawn();
    r.map(|_| ()).map_err(err)
}

/// The folders people chose for their results, now or earlier (see `saving` in core.js).
fn chosen_folders(text: &str) -> Vec<PathBuf> {
    fn walk(v: &serde_json::Value, out: &mut Vec<PathBuf>) {
        match v {
            serde_json::Value::String(s) if Path::new(s).is_absolute() => out.push(PathBuf::from(s)),
            serde_json::Value::Array(l) => l.iter().for_each(|v| walk(v, out)),
            serde_json::Value::Object(o) => o.values().for_each(|v| walk(v, out)),
            _ => {}
        }
    }
    let mut out = Vec::new();
    if let Ok(v) = serde_json::from_str(text) {
        walk(&v, &mut out);
    }
    out
}

/// Open a saved result in the program the person uses for it. Only files in the folders the app saves to (Downloads\\Sheetring,
/// Downloads\\Filebench from before it was renamed, the client folders, and the ones people chose), and only
/// documents, pictures, sound and video: never something that would run.
#[tauri::command]
fn open_saved(path: String) -> Result<(), String> {
    let p = plain(fs::canonicalize(expand(&path)).map_err(err)?);
    let mut ours = vec![home().join("Downloads/Sheetring"), home().join("Downloads/Filebench"), home().join("Sheetring Clients"), home().join("Filebench Clients")];
    ours.extend(chosen_folders(&fs::read_to_string(ring_home().join("saving.json")).unwrap_or_default()));
    if !ours.iter().filter_map(|p| fs::canonicalize(p).ok()).map(plain).any(|root| can_open(&p, &root)) {
        return Err("EPERM: this kind of file can only be shown in its folder".into());
    }
    #[cfg(windows)]
    let r = Command::new("explorer.exe").raw_arg(format!("\"{p}\"")).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(&p).spawn();
    #[cfg(not(any(windows, target_os = "macos")))]
    let r = Command::new("xdg-open").arg(&p).spawn();
    r.map(|_| ()).map_err(err)
}

fn can_open(path: &str, root: &str) -> bool {
    const KINDS: [&str; 28] = [
        "pdf", "xlsx", "csv", "txt", "md", "json", "srt", "vtt", "docx", "png", "jpg", "jpeg", "webp", "gif", "bmp", "avif", "ico", "mp4",
        "webm", "mov", "mkv", "mp3", "m4a", "wav", "ogg", "flac", "zip", "ics",
    ];
    let p = Path::new(path);
    p.starts_with(root) && p.extension().is_some_and(|e| KINDS.contains(&e.to_string_lossy().to_lowercase().as_str()))
}

// ---------- the drag ring ----------

/// Copy the ring that ships with the app into ~/.filebench and start it. It adds itself to startup,
/// and keeps running when the app is closed.
#[tauri::command]
fn ring_install(app: AppHandle) -> Result<(), String> {
    let src = app
        .path()
        .resolve("resources/FilebenchRing.exe", tauri::path::BaseDirectory::Resource)
        .map_err(|e| format!("ENOENT: {e}"))?;
    let dir = ring_home();
    fs::create_dir_all(&dir).map_err(err)?;
    let exe = dir.join("FilebenchRing.exe");
    if exe.exists() {
        let _ = quiet(Command::new(&exe).arg("--quit")).status();
        std::thread::sleep(Duration::from_millis(400));
        let _ = quiet(Command::new("taskkill").args(["/f", "/im", "FilebenchRing.exe"])).status();
    }
    // the old copy can take a moment to let go of its file
    let mut last = None;
    for _ in 0..10 {
        match fs::copy(&src, &exe) {
            Ok(_) => {
                last = None;
                break;
            }
            Err(e) => {
                last = Some(e);
                std::thread::sleep(Duration::from_millis(300));
            }
        }
    }
    if let Some(e) = last {
        return Err(err(e));
    }
    let mut cmd = Command::new(&exe);
    #[cfg(windows)]
    cmd.creation_flags(DETACHED);
    cmd.spawn().map(|_| ()).map_err(err)
}

/// Stop the ring and take it out of startup.
#[tauri::command]
fn ring_uninstall() -> Result<(), String> {
    let exe = ring_home().join("FilebenchRing.exe");
    if exe.exists() {
        quiet(Command::new(exe).arg("--uninstall")).status().map_err(err)?;
    }
    Ok(())
}

// ---------- reading text in pictures (on this computer) ----------

mod ocr;
mod print;

/// The picture's bytes arrive as the raw request body; an optional language tag comes in x-lang.
#[tauri::command]
async fn ocr_read(request: Request<'_>) -> Result<ocr::Reading, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("EINVAL: expected the picture's bytes".into());
    };
    let data = data.clone();
    let lang = request.headers().get("x-lang").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    tauri::async_runtime::spawn_blocking(move || ocr::read(&data, &lang))
        .await
        .map_err(|e| format!("EIO: {e}"))?
}

/// A picture the web view can't open (HEIC), as a JPEG.
#[tauri::command]
async fn picture_open(request: Request<'_>) -> Result<Response, String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("EINVAL: expected the picture's bytes".into());
    };
    let data = data.clone();
    tauri::async_runtime::spawn_blocking(move || ocr::to_jpeg(&data))
        .await
        .map_err(|e| format!("EIO: {e}"))?
        .map(Response::new)
}

#[tauri::command]
async fn ocr_languages() -> Result<Vec<ocr::Lang>, String> {
    tauri::async_runtime::spawn_blocking(ocr::languages).await.map_err(|e| format!("EIO: {e}"))?
}

// ---------- the AI server ----------

mod ai;
mod bridge;
mod licence;
mod mcp;

/// Parts that some builds add from outside this repo (see build.rs). There are none here.
mod extra {
    include!(concat!(env!("OUT_DIR"), "/extra.rs"));
}

#[tauri::command]
async fn extra_call(name: String, args: serde_json::Value) -> Result<serde_json::Value, String> {
    extra::call(&name, args).await
}

/// Where Claude desktop keeps its settings: the usual place, and the one the Microsoft Store copy uses.
fn claude_configs() -> Vec<PathBuf> {
    let mut found = Vec::new();
    if let Some(roaming) = std::env::var_os("APPDATA") {
        let dir = PathBuf::from(roaming).join("Claude");
        if dir.is_dir() {
            found.push(dir.join("claude_desktop_config.json"));
        }
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        if let Ok(rd) = fs::read_dir(PathBuf::from(local).join("Packages")) {
            for e in rd.flatten() {
                if e.file_name().to_string_lossy().starts_with("Claude_") {
                    let dir = e.path().join("LocalCache").join("Roaming").join("Claude");
                    if dir.is_dir() {
                        found.push(dir.join("claude_desktop_config.json"));
                    }
                }
            }
        }
    }
    found
}

/// Add Sheetring to one Claude settings file, keeping everything else in it. A copy of the old file is
/// kept next to it.
fn add_to_config(path: &std::path::Path, exe: &str) -> Result<(), String> {
    use serde_json::{json, Value};
    let mut cfg: Value = match fs::read_to_string(path) {
        Ok(s) if !s.trim().is_empty() => {
            serde_json::from_str(&s).map_err(|_| format!("{} isn't valid JSON, so it was left alone.", path.display()))?
        }
        _ => json!({}),
    };
    if !cfg.is_object() {
        return Err(format!("{} isn't a settings object, so it was left alone.", path.display()));
    }
    if path.exists() {
        let _ = fs::copy(path, path.with_extension("json.before-sheetring"));
    }
    if !cfg["mcpServers"].is_object() {
        cfg["mcpServers"] = json!({});
    }
    cfg["mcpServers"].as_object_mut().unwrap().remove(OLD_NAME);
    cfg["mcpServers"]["sheetring"] = json!({ "command": exe, "args": ["--mcp"] });
    fs::write(path, serde_json::to_string_pretty(&cfg).unwrap()).map_err(err)
}

/// The app's name in Claude's settings before it was renamed.
const OLD_NAME: &str = "filebench";

/// Someone added the app to Claude under its old name, and the program that entry starts is gone: point it here.
/// Settings without such an entry are left alone.
fn renamed_in_config(path: &std::path::Path, exe: &str) -> bool {
    let old = fs::read_to_string(path).ok().and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok());
    let command = old.as_ref().and_then(|v| v["mcpServers"][OLD_NAME]["command"].as_str()).unwrap_or("");
    let ours = command.to_lowercase().ends_with(r"\filebench\filebench.exe");
    ours && !Path::new(command).exists() && add_to_config(path, exe).is_ok()
}

/// What the setup screen needs: this program's path, and whether Claude desktop is installed.
#[tauri::command]
fn mcp_setup() -> serde_json::Value {
    let exe = std::env::current_exe().map(plain).unwrap_or_default();
    let configs = claude_configs();
    let added = configs.iter().any(|p| {
        fs::read_to_string(p).ok().and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok()).map_or(false, |v| v["mcpServers"]["sheetring"].is_object())
    });
    serde_json::json!({ "exe": exe, "claude": !configs.is_empty(), "added": added })
}

/// Add Sheetring to Claude desktop's settings.
#[tauri::command]
fn mcp_add_claude() -> Result<usize, String> {
    let exe = std::env::current_exe().map(plain).map_err(err)?;
    let configs = claude_configs();
    if configs.is_empty() {
        return Err("Couldn't find Claude desktop on this computer.".into());
    }
    for p in &configs {
        add_to_config(p, &exe)?;
    }
    Ok(configs.len())
}

// ---------- updates ----------
// The one thing the app does online by itself: ask GitHub whether a newer version exists. The answer is
// signed, and the app refuses an update whose signature doesn't match the key built into it.

/// `version`: the newer version's number, or null when this is the latest. `off`: nothing was checked.
#[tauri::command]
async fn update_check(app: AppHandle, asked: bool) -> Result<serde_json::Value, String> {
    use tauri_plugin_updater::UpdaterExt;
    // an empty file named no-updates in ~/.filebench turns the check off, unless the person asks for one
    if !asked && ring_home().join("no-updates").exists() {
        return Ok(serde_json::json!({ "off": true }));
    }
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    Ok(serde_json::json!({ "version": update.map(|u| u.version) }))
}

/// Download the newer version, install it and restart.
#[tauri::command]
async fn update_install(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let Some(update) = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())? else {
        return Ok(());
    };
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    app.restart();
}

fn bring_to_front(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        // Windows won't always hand focus to a window that's already open; staying on top for a moment does it
        let _ = w.set_always_on_top(true);
        let _ = w.set_focus();
        let _ = w.set_always_on_top(false);
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    // started by an AI app: be the AI server, with no window
    if args.iter().any(|a| a == "--mcp") {
        mcp::run();
        return;
    }
    // started by the AI server: run the tools, but keep the window hidden until someone opens it
    let background = args.iter().any(|a| a == "--background");

    tauri::Builder::default()
        // a second start (from the ring, the Start menu or a shortcut) brings back the open window,
        // which then picks up whatever was dropped on the ring
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if !args.iter().any(|a| a == "--background") {
                bring_to_front(app)
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(move |app| {
            bridge::start(app.handle());
            ai::init(app.handle());
            if background {
                bridge::close_when_idle(app.handle(), Duration::from_secs(15 * 60));
            } else if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
            }
            // the ring reads this to know which program to open when a file is dropped on it
            let dir = ring_home();
            let _ = fs::create_dir_all(&dir);
            if let Ok(exe) = std::env::current_exe() {
                let exe = plain(exe);
                for p in claude_configs() {
                    renamed_in_config(&p, &exe);
                }
                let _ = fs::write(dir.join("app.txt"), exe);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            home_dir,
            fs_exists,
            fs_read,
            fs_read_text,
            fs_write,
            fs_write_text,
            fs_list,
            fs_mkdir,
            fs_rm,
            fs_realpath,
            files::fs_tree,
            files::fs_read_part,
            files::fs_append,
            files::fs_move,
            files::pick_folder,
            show_in_folder,
            open_saved,
            picture_open,
            ring_install,
            ring_uninstall,
            update_check,
            update_install,
            ocr_read,
            ocr_languages,
            print::page_pdf,
            bridge::bridge_ready,
            bridge::bridge_reply,
            mcp_setup,
            mcp_add_claude,
            ai::ai_status,
            ai::ai_download,
            ai::ai_cancel,
            ai::ai_remove,
            ai::ai_start,
            ai::ai_stop,
            ai::ai_chat,
            licence::licence_status,
            licence::licence_activate,
            licence::licence_remove,
            extra_call,
        ])
        .build(tauri::generate_context!())
        .expect("Sheetring couldn't start")
        .run(|app, event| {
            // stop the AI engine with the app (the job object also does, if the app crashes)
            if let tauri::RunEvent::Exit = event {
                ai::stop_all(app);
            }
        });
}

#[cfg(test)]
mod open_tests {
    use super::{can_open, chosen_folders};

    #[test]
    fn reads_the_chosen_folders() {
        let dir = std::env::temp_dir();
        let text = serde_json::json!({ "main": dir, "before": { "main": [dir.join("x")], "other": ["relative", 3] } }).to_string();
        assert_eq!(chosen_folders(&text), vec![dir.join("x"), dir.clone()]);
        assert!(chosen_folders("damaged").is_empty());
    }

    #[test]
    fn opens_only_saved_documents() {
        let dir = std::env::temp_dir().join("Sheetring");
        let at = |n: &str| can_open(&dir.join(n).to_string_lossy(), &dir.to_string_lossy());
        assert!(at("a.XLSX"));
        assert!(at("photos/b.jpg"));
        assert!(at("dates.ics"));
        assert!(!at("setup.exe"));
        assert!(!at("page.html"));
        assert!(!at("no-extension"));
        assert!(!can_open(&std::env::temp_dir().join("Sheetring2/c.pdf").to_string_lossy(), &dir.to_string_lossy()));
    }
}

#[cfg(test)]
mod tests {
    use super::add_to_config;

    #[test]
    fn adds_itself_and_keeps_the_rest() {
        let dir = std::env::temp_dir().join(format!("fb-cfg-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("claude_desktop_config.json");
        std::fs::write(&p, r#"{"mcpServers":{"other":{"command":"x"}},"preferences":{"a":1}}"#).unwrap();
        add_to_config(&p, r"C:\Apps\sheetring.exe").unwrap();
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&p).unwrap()).unwrap();
        assert_eq!(v["mcpServers"]["other"]["command"], "x");
        assert_eq!(v["preferences"]["a"], 1);
        assert_eq!(v["mcpServers"]["sheetring"]["command"], r"C:\Apps\sheetring.exe");
        assert_eq!(v["mcpServers"]["sheetring"]["args"][0], "--mcp");
        assert!(dir.join("claude_desktop_config.json.before-sheetring").exists());

        // a file that isn't valid JSON is left exactly as it was
        std::fs::write(&p, "{ not json").unwrap();
        assert!(add_to_config(&p, "x").is_err());
        assert_eq!(std::fs::read_to_string(&p).unwrap(), "{ not json");

        // no file yet: one is made
        let q = dir.join("new.json");
        add_to_config(&q, "y").unwrap();
        assert!(std::fs::read_to_string(&q).unwrap().contains("--mcp"));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}

#[cfg(test)]
mod list_tests {
    use super::*;

    #[test]
    fn takes_over_its_old_entry_only_when_that_program_is_gone() {
        let dir = std::env::temp_dir().join(format!("sheetring-renamed-{}", std::process::id()));
        let old = dir.join("Filebench").join("filebench.exe");
        fs::create_dir_all(old.parent().unwrap()).unwrap();
        fs::write(&old, "").unwrap();
        let p = dir.join("claude.json");
        let save = |command: &str| {
            let v = serde_json::json!({ "mcpServers": { "filebench": { "command": command, "args": ["--mcp"] }, "other": { "command": "x" } } });
            fs::write(&p, v.to_string()).unwrap();
        };
        save(&old.to_string_lossy());
        assert!(!renamed_in_config(&p, r"C:\Apps\sheetring.exe"), "the old app is still there");
        fs::remove_file(&old).unwrap();
        assert!(renamed_in_config(&p, r"C:\Apps\sheetring.exe"));
        let v: serde_json::Value = serde_json::from_str(&fs::read_to_string(&p).unwrap()).unwrap();
        assert_eq!(v["mcpServers"]["sheetring"]["command"], r"C:\Apps\sheetring.exe");
        assert!(v["mcpServers"]["filebench"].is_null() && v["mcpServers"]["other"].is_object());
        assert!(!renamed_in_config(&p, "x"), "nothing left to change");
        save(r"C:\Someone\else.exe");
        assert!(!renamed_in_config(&p, "x"), "not our program");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn lists_files_a_few_levels_down() {
        let root = std::env::temp_dir().join(format!("fb-list-{}", std::process::id()));
        let deep = root.join("a").join("b");
        fs::create_dir_all(&deep).unwrap();
        fs::create_dir_all(root.join("node_modules")).unwrap();
        fs::write(root.join("pay.pdf"), b"x").unwrap();
        fs::write(root.join("note.txt"), b"x").unwrap();
        fs::write(deep.join("id.JPG"), b"x").unwrap();
        fs::write(root.join("node_modules").join("skip.pdf"), b"x").unwrap();
        let found = fs_list(plain(root.clone()), Some(2), Some(vec!["pdf".into(), ".jpg".into()])).unwrap();
        let mut names: Vec<_> = found.iter().map(|e| e.name.clone()).collect();
        names.sort();
        assert_eq!(names, ["id.JPG", "pay.pdf"]);
        assert!(found.iter().all(|e| e.size == 1 && e.modified > 0));
        assert_eq!(fs_list(plain(root.clone()), Some(1), None).unwrap().len(), 2);
        assert!(fs_list(plain(root.join("pay.pdf")), None, None).is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
