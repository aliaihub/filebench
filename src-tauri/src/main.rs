// Filebench as a standalone desktop app.
//
// The window shows the same pages as the Claude app (built into ../dist by scripts/build-web.mjs).
// This file gives those pages what the Claude app used to: reading and saving files, the home folder,
// "show in folder", and the drag ring. The only thing that goes online is the update check (see PRIVACY.md).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;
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
fn err(e: std::io::Error) -> String {
    let code = match e.kind() {
        ErrorKind::NotFound => "ENOENT",
        ErrorKind::PermissionDenied => "EACCES",
        ErrorKind::AlreadyExists => "EEXIST",
        ErrorKind::InvalidInput => "EINVAL",
        _ => "EIO",
    };
    format!("{code}: {e}")
}

fn plain(p: PathBuf) -> String {
    let s = p.to_string_lossy().into_owned();
    match s.strip_prefix(r"\\?\") {
        Some(rest) => rest.to_string(),
        None => s,
    }
}

/// Where the drag ring and its files live.
fn ring_home() -> PathBuf {
    home().join(".filebench")
}

fn quiet(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    cmd.creation_flags(NO_WINDOW);
    cmd
}

// ---------- files ----------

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

#[tauri::command]
async fn ocr_languages() -> Result<Vec<ocr::Lang>, String> {
    tauri::async_runtime::spawn_blocking(ocr::languages).await.map_err(|e| format!("EIO: {e}"))?
}

// ---------- updates ----------
// The one thing the app does online by itself: ask GitHub whether a newer version exists. The answer is
// signed, and the app refuses an update whose signature doesn't match the key built into it.

/// The newer version's number, or nothing when this is the latest.
#[tauri::command]
async fn update_check(app: AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_updater::UpdaterExt;
    // an empty file named no-updates in ~/.filebench turns the check off
    if ring_home().join("no-updates").exists() {
        return Ok(None);
    }
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    Ok(update.map(|u| u.version))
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
    tauri::Builder::default()
        // a second start (from the ring, the Start menu or a shortcut) brings back the open window,
        // which then picks up whatever was dropped on the ring
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| bring_to_front(app)))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|_app| {
            // the ring reads this to know which program to open when a file is dropped on it
            let dir = ring_home();
            let _ = fs::create_dir_all(&dir);
            if let Ok(exe) = std::env::current_exe() {
                let _ = fs::write(dir.join("app.txt"), plain(exe));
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
            fs_mkdir,
            fs_rm,
            fs_realpath,
            show_in_folder,
            ring_install,
            ring_uninstall,
            update_check,
            update_install,
            ocr_read,
            ocr_languages,
        ])
        .run(tauri::generate_context!())
        .expect("Filebench couldn't start");
}
