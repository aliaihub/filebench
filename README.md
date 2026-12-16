# Filebench

A desktop app with 79 file tools that run on your own computer. Compress, convert, trim and crop video and audio. Merge, sign and protect PDFs. Shrink, resize and clean up photos. Plus text and developer utilities. Nothing is uploaded.

Filebench is a Claude artifact. Install it from the Claude desktop app and it gets its own window. Opened anywhere else, it shows an install page, with a link to use it in the browser for now.

## Using it

- **Drop a file, or pick a task.** The home screen asks *What do you want to do?*: Email a video, Send on WhatsApp, Make a Reel, Shrink photos, Sign a PDF, and others. When you drop a file, the tasks that fit it light up.
- **Aim for a size, not a quality number.** Compress video takes a target such as *Under 25 MB (email)*, *16 MB (WhatsApp)* or *10 MB (Discord)*. Compress images takes *Under 200 KB / 500 KB / 1 MB / 2 MB each*. Filebench works out the settings. If a file is already small enough, it keeps the original.
- **Trim and crop by dragging.** Trim video, Trim audio and Video to GIF show the clip with a timeline and two handles (with a waveform for audio). Crop video and Crop images show a box you can move and resize, locked to 9:16, 1:1, 4:5 or 16:9 if you choose a shape.
- **Then keep going.** Each result shows how much smaller it got, a before/after slider for images, and the next tools that fit. Every step you chain can be saved as a recipe and rerun on the next file in one go. It comes with three recipes: *Make a Reel or TikTok*, *Share photos safely* and *Photos to a small PDF*.
- **Saving.** In the app, results go straight to `Downloads\Filebench` with a *Show in folder* button. In a browser they download as usual.

## The drag ring (Windows)

Start dragging any file on your desktop or in File Explorer. The best tools for that file appear in a ring around the cursor. Drop it on one and Filebench opens that tool with the file loaded.

To turn it on, click **Turn it on** on the home screen, or **Drag ring** at the top. Windows asks once for three permissions:

| Permission | Why |
| --- | --- |
| Floating window | The small, always-on-top shelf the ring comes from |
| Full access | A small PowerShell helper that notices file drags outside the window; also lets results save straight to Downloads |
| Menu bar / tray | The tray icon to open Filebench, show the strip, or turn things off |

With **Start Filebench with Windows** ticked (the default), it copies Filebench's Start menu shortcut into your Startup folder, so the ring is ready after each restart. You can turn this off from the tray icon.

Once set up, Filebench parks as an invisible shelf. Nothing shows until you drag a file. To use the full window, click the tray icon and choose *Open Filebench*, or click ⤢ on the strip.

**After an update.** Claude asks for permissions again whenever a new version of the app loads. Filebench notices this and shows *Filebench was updated. Turn the drag ring back on?*: one click turns it back on.

On macOS and Linux you get the drop shelf (a small always-on-top target) without the ring.

## Files

| File | What's in it |
| --- | --- |
| `index.html` | Page, manifest (permissions), script order |
| `core.js` | Shared helpers: library loading, saving, toasts, crop maths |
| `t-media.js`, `t-image.js`, `t-pdf.js`, `t-text.js` | The tools, grouped by kind |
| `main.js` | Home, tasks, recipes, the tool page, trim and crop editors, results, desktop app, shelf and drag ring |
| `style.css` | All styles |
| `lib/` | Bundled libraries, so the app works offline. Each falls back to a CDN copy if the bundled one fails to load. |

No build step: these files are served as they are.

### Bundled libraries

[mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0), [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT), [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0), [JSZip](https://github.com/Stuk/jszip) (MIT or GPLv3), [lamejs](https://github.com/zhuker/lamejs) (LGPL-3.0), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).

## Running it locally

Serve the folder over HTTP, for example `python -m http.server`, and open it in a browser. You get the browser version: everything except the shelf, the ring and saving straight to Downloads.
