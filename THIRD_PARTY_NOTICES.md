# Third-party notices

Sheetring bundles these libraries in `lib/` so it works offline. Each is used unchanged, under its own license.

| File | Library | License | Source |
| --- | --- | --- | --- |
| `lib/mediabunny.min.mjs` | mediabunny | MPL-2.0 | https://github.com/Vanilagy/mediabunny |
| `lib/pdf-lib.min.js` | pdf-lib | MIT | https://github.com/Hopding/pdf-lib |
| `lib/pdf.min.js`, `lib/pdf.worker.min.js` | PDF.js | Apache-2.0 | https://github.com/mozilla/pdf.js |
| `lib/jszip.min.js` | JSZip | MIT (dual-licensed MIT or GPLv3; used under MIT) | https://github.com/Stuk/jszip |
| `lib/lamejs.iife.js` | lamejs | LGPL-3.0 | https://github.com/zhuker/lamejs |
| `lib/qrcode.js` | qrcode-generator | MIT | https://github.com/kazuhikoarase/qrcode-generator |

The MPL-2.0 and LGPL-3.0 files are shipped as separate, unmodified files, so you can swap in your own build of either library by replacing its file. Their full license texts are at the source links above.

## The Windows app

The Windows app also includes:

| What | License | Source |
| --- | --- | --- |
| Inter and Inter Tight fonts (`dist/fonts/`, from @fontsource) | SIL Open Font License 1.1 | https://github.com/rsms/inter |
| Tauri and its plugins (the app's window and backend) | MIT or Apache-2.0 | https://github.com/tauri-apps/tauri |
| Rust crates used by the backend | MIT or Apache-2.0 (see `src-tauri/Cargo.lock`) | https://crates.io |

The window itself is Microsoft Edge WebView2, which comes with Windows.

### Downloaded only when you ask

These aren't part of the app. The **AI** panel downloads them from their own publishers once you confirm, and they keep their own licences:

| What | License | Source |
| --- | --- | --- |
| llama.cpp `llama-server` (Vulkan build b13514) | MIT | https://github.com/ggml-org/llama.cpp |
| Qwen3 1.7B, Qwen3 4B Instruct 2507, Qwen3 8B (GGUF Q4_K_M files by Unsloth) | Apache-2.0 | https://huggingface.co/Qwen, https://huggingface.co/unsloth |
