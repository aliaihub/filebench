//! Files too big to pass to the pages in one go, complete folder listings, and Windows' own "choose a folder" box.
//! Everything here runs off the main thread, so a slow USB drive never freezes the window.

use std::fs::{self, File, OpenOptions};
use std::io::{ErrorKind, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

use tauri::ipc::{InvokeBody, Request, Response};

use crate::{err, expand, plain, Entry};

async fn away<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|e| format!("EIO: {e}"))?
}

/// Every file in a folder, at any depth. Unlike fs_list nothing is left out: a folder that can't be read is an error.
/// Links to other places aren't followed.
#[tauri::command]
pub async fn fs_tree(path: String) -> Result<Vec<Entry>, String> {
    away(move || tree(expand(&path))).await
}

fn tree(root: PathBuf) -> Result<Vec<Entry>, String> {
    let mut out = Vec::new();
    let mut todo = vec![root];
    while let Some(dir) = todo.pop() {
        for item in fs::read_dir(&dir).map_err(err)? {
            let item = item.map_err(err)?;
            let kind = item.file_type().map_err(err)?;
            if kind.is_dir() {
                todo.push(item.path());
            } else if kind.is_file() {
                out.push(Entry::new(&item, &item.metadata().map_err(err)?));
            }
        }
    }
    Ok(out)
}

/// Part of a file: `len` bytes from `at`, or fewer at its end.
#[tauri::command]
pub async fn fs_read_part(path: String, at: u64, len: u32) -> Result<Response, String> {
    away(move || part(&expand(&path), at, len).map(Response::new)).await
}

fn part(path: &Path, at: u64, len: u32) -> Result<Vec<u8>, String> {
    let mut f = File::open(path).map_err(err)?;
    f.seek(SeekFrom::Start(at)).map_err(err)?;
    let mut out = Vec::new();
    f.take(len.into()).read_to_end(&mut out).map_err(err)?;
    Ok(out)
}

/// Adds the bytes in the request body to the end of the file in x-path, which is made if needed. With x-last, it
/// returns only when everything is really on the disk, so a USB drive can be taken out.
#[tauri::command]
pub async fn fs_append(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("EINVAL: expected the file's bytes".into());
    };
    let data = data.clone();
    let path = request.headers().get("x-path").and_then(|v| v.to_str().ok()).ok_or("EINVAL: missing the file path")?;
    let path = percent_encoding::percent_decode_str(path).decode_utf8().map_err(|e| format!("EINVAL: {e}"))?.into_owned();
    let last = request.headers().contains_key("x-last");
    away(move || append(&expand(&path), &data, last)).await
}

fn append(path: &Path, data: &[u8], last: bool) -> Result<(), String> {
    let mut f = OpenOptions::new().create(true).append(true).open(path).map_err(err)?;
    f.write_all(data).map_err(err)?;
    if last { f.sync_all().map_err(err) } else { Ok(()) }
}

/// Renames a file or folder. Never replaces what is already there.
#[tauri::command]
pub async fn fs_move(from: String, to: String) -> Result<(), String> {
    away(move || rename(&expand(&from), &expand(&to))).await
}

fn rename(from: &Path, to: &Path) -> Result<(), String> {
    if to.exists() {
        return Err(err(ErrorKind::AlreadyExists.into()));
    }
    fs::rename(from, to).map_err(err)
}

/// Windows' own box for choosing a folder. None when it's cancelled.
#[tauri::command]
pub async fn pick_folder(window: tauri::WebviewWindow, title: String) -> Result<Option<String>, String> {
    #[cfg(windows)]
    {
        let owner = window.hwnd().map_err(|e| format!("EIO: {e}"))?.0 as isize;
        // the box needs a thread of its own, set up the way Windows expects
        let (send, get) = std::sync::mpsc::channel();
        std::thread::spawn(move || send.send(choose(owner, &title)));
        away(move || get.recv().map_err(|e| format!("EIO: {e}"))?).await
    }
    #[cfg(not(windows))]
    {
        let _ = (window, title);
        Err("ENOSYS: only on Windows for now".into())
    }
}

#[cfg(windows)]
fn choose(owner: isize, title: &str) -> Result<Option<String>, String> {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::{ERROR_CANCELLED, HWND};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{FileOpenDialog, IFileOpenDialog, FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS, SIGDN_FILESYSPATH};
    let run = || -> windows::core::Result<Option<String>> {
        unsafe {
            let ask: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            ask.SetOptions(ask.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM)?;
            ask.SetTitle(&HSTRING::from(title))?;
            if let Err(e) = ask.Show(Some(HWND(owner as *mut _))) {
                return if e.code() == ERROR_CANCELLED.to_hresult() { Ok(None) } else { Err(e) };
            }
            let name = ask.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            let path = name.to_string();
            CoTaskMemFree(Some(name.0 as *const _));
            Ok(Some(path?))
        }
    };
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok().map_err(|e| format!("EIO: {}", e.message()))?;
        let got = run();
        CoUninitialize();
        got.map(|p| p.map(|p| plain(PathBuf::from(p)))).map_err(|e| format!("EIO: {}", e.message()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_reads_moves_and_lists_everything() {
        let root = std::env::temp_dir().join(format!("sheetring-parts-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("a").join("target").join(".hidden")).unwrap();
        let f = root.join("big.part");
        append(&f, b"hello ", false).unwrap();
        append(&f, b"world", true).unwrap();
        assert_eq!(part(&f, 6, 100).unwrap(), b"world");
        assert_eq!(part(&f, 0, 5).unwrap(), b"hello");
        assert!(part(&f, 50, 5).unwrap().is_empty());
        rename(&f, &root.join("big")).unwrap();
        fs::write(&f, b"new").unwrap();
        assert!(rename(&f, &root.join("big")).unwrap_err().starts_with("EEXIST"), "it was replaced");
        assert_eq!(fs::read(root.join("big")).unwrap(), b"hello world");
        // folders that fs_list leaves out are here too, and so is everything past its limit
        fs::write(root.join("a").join("target").join(".hidden").join("x"), b"x").unwrap();
        for n in 0..5100 {
            fs::write(root.join("a").join(n.to_string()), b"").unwrap();
        }
        assert_eq!(tree(root.clone()).unwrap().len(), 5103);
        assert!(tree(root.join("nowhere")).is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
