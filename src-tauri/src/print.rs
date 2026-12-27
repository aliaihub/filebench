//! Turning a page into a PDF, with the web view's own printing. Nothing is sent to a printer, and no window opens.
//! t-word.js puts the pages in the window, hidden on screen and shown only in print, and asks for this.

use serde::Deserialize;

/// Sizes in inches.
#[derive(Deserialize)]
pub struct Paper {
    width: f64,
    height: f64,
    top: f64,
    bottom: f64,
    left: f64,
    right: f64,
}

impl Paper {
    fn fits(&self) -> bool {
        let all = [self.width, self.height, self.top, self.bottom, self.left, self.right];
        all.iter().all(|n| n.is_finite() && *n >= 0.0)
            && (0.5..=200.0).contains(&self.width)
            && (0.5..=200.0).contains(&self.height)
            && self.top + self.bottom < self.height
            && self.left + self.right < self.width
    }
}

#[tauri::command]
pub async fn page_pdf(window: tauri::WebviewWindow, paper: Paper) -> Result<tauri::ipc::Response, String> {
    if !paper.fits() {
        return Err("EINVAL: that isn't a page size".into());
    }
    #[cfg(windows)]
    {
        let (done, wait) = std::sync::mpsc::channel();
        let failed = done.clone();
        window
            .with_webview(move |view| {
                if let Err(e) = unsafe { win::print(&view, &paper, done) } {
                    let _ = failed.send(Err(win::fail(e)));
                }
            })
            .map_err(|e| format!("EIO: {e}"))?;
        tauri::async_runtime::spawn_blocking(move || wait.recv_timeout(std::time::Duration::from_secs(300)))
            .await
            .map_err(|e| format!("EIO: {e}"))?
            .map_err(|_| "EIO: making the PDF took too long".to_string())?
            .map(tauri::ipc::Response::new)
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        Err("ENOSYS: only on Windows for now".into())
    }
}

#[cfg(windows)]
type Answer = Result<Vec<u8>, String>;

#[cfg(windows)]
mod win {
    use super::{Answer, Paper};
    use std::sync::mpsc::Sender;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2_16, COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
    };
    use webview2_com::PrintToPdfStreamCompletedHandler;
    use windows::core::{Error, Interface, Result};
    use windows::Win32::Foundation::E_FAIL;
    use windows::Win32::System::Com::IStream;

    pub fn fail(e: Error) -> String {
        format!("EIO: {}", e.message())
    }

    pub unsafe fn print(view: &tauri::webview::PlatformWebview, p: &Paper, done: Sender<Answer>) -> Result<()> {
        let core: ICoreWebView2_16 = view.controller().CoreWebView2()?.cast()?;
        let env: ICoreWebView2Environment6 = view.environment().cast()?;
        let s = env.CreatePrintSettings()?;
        // the width and height are the page as it's seen, so it's never turned
        s.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT)?;
        s.SetScaleFactor(1.0)?;
        s.SetPageWidth(p.width)?;
        s.SetPageHeight(p.height)?;
        s.SetMarginTop(p.top)?;
        s.SetMarginBottom(p.bottom)?;
        s.SetMarginLeft(p.left)?;
        s.SetMarginRight(p.right)?;
        s.SetShouldPrintBackgrounds(true)?;
        s.SetShouldPrintSelectionOnly(false)?;
        s.SetShouldPrintHeaderAndFooter(false)?;
        let handler = PrintToPdfStreamCompletedHandler::create(Box::new(move |code, stream| {
            let read = code.and_then(|_| stream.ok_or_else(|| Error::from(E_FAIL))).and_then(|s| read(&s));
            let _ = done.send(read.map_err(fail));
            Ok(())
        }));
        core.PrintToPdfStream(&s, &handler)
    }

    fn read(s: &IStream) -> Result<Vec<u8>> {
        let (mut all, mut part) = (Vec::new(), vec![0u8; 1 << 16]);
        loop {
            let mut n = 0u32;
            unsafe { s.Read(part.as_mut_ptr().cast(), part.len() as u32, Some(&mut n)) }.ok()?;
            if n == 0 {
                return Ok(all);
            }
            all.extend_from_slice(&part[..n as usize]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Paper;

    #[test]
    fn takes_only_real_page_sizes() {
        let p = |width, height, top, bottom| Paper { width, height, top, bottom, left: 0.0, right: 0.0 }.fits();
        assert!(p(8.5, 11.0, 1.0, 1.0));
        assert!(p(11.0, 8.5, 0.0, 0.0));
        assert!(!p(8.5, 2.0, 1.0, 1.0), "no room left");
        assert!(!p(f64::NAN, 11.0, 0.0, 0.0));
        assert!(!p(0.0, 11.0, 0.0, 0.0));
        assert!(!p(8.5, 11.0, -1.0, 0.0));
    }
}
