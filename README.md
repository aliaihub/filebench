# Sheetring

Bookkeeping that stays on your own computer. Drop in bank statements and receipts, and get spreadsheets that are checked to add up. Nothing is uploaded, and there's no account.

Sheetring is a Windows app for bookkeepers and small businesses:

- **Bank statements to Excel.** Reads PDF and scanned statements, and checks that the balances and payments agree. Lines that don't fit are shown to you on the original page.
- **Receipts to Excel.** Reads photos and PDFs of receipts: the shop, date, tax and total, beside the picture they came from. The ones it isn't sure about are marked for a look.
- **Match receipts to the bank.** Shows which payments have no receipt yet.
- **GST/HST summary.** Adds up the tax on a client's receipts for each return. It doesn't send anything to the CRA.
- **Client folders.** Keeps each client's receipts and statements together.

These are part of Sheetring Pro, which you can try before you pay. See [sheetring.com](https://sheetring.com). Their code isn't in this repository.

**About 80 free file tools come with it**, and they're what this repository holds: merge, sign, compress and protect PDFs, shrink and clean up photos, compress, trim and convert video and audio, read text in scans, and more.

There are two ways to run it:

- **The Windows app.** Download the installer from [Releases](https://github.com/aliaihub/filebench/releases). It's about 3 MB, installs for your user only (no admin rights needed), includes the drag ring, and asks for no permissions. The installer isn't code-signed yet, so Windows may show *Windows protected your PC* the first time: click **More info**, then **Run anyway**.
- **Inside the Claude desktop app.** Sheetring is also a Claude artifact. Installed from the Claude desktop app, it gets its own window. Opened anywhere else, it shows an install page, with a link to use it in the browser.

Both run the same free tools from the same code. The bookkeeping tools are only in the Windows app.

**Private by design.** Every tool runs on your computer. Files aren't uploaded anywhere, there's no Sheetring account, and there are no analytics. The Windows app goes online for one thing only: checking for updates. [PRIVACY.md](PRIVACY.md) lists exactly what goes online in each version.

## Using it

- **See only the tools you use.** The first time, Sheetring asks what you'll use it for: bookkeeping, photos and video, paperwork, code, *Keep it simple* (four big buttons, larger text) or everything. That fills your main window. Change it with **Edit**, or click the ★ on any tool. The other tools are under **All tools** and in search (Ctrl K).
- **Drop a file, or pick a task.** With every tool showing, the home screen asks *What do you want to do?*: Email a video, Send on WhatsApp, Make a Reel, Shrink photos, Sign a PDF, and others. When you drop a file, the tasks that fit it light up.
- **Aim for a size, not a quality number.** Compress video takes a target such as *Under 25 MB (email)*, *16 MB (WhatsApp)* or *10 MB (Discord)*. Compress images takes *Under 200 KB / 500 KB / 1 MB / 2 MB each*. Sheetring works out the settings. If a file is already small enough, it keeps the original.
- **Trim and crop by dragging.** Trim video, Trim audio and Video to GIF show the clip with a timeline and two handles (with a waveform for audio). Crop video and Crop images show a box you can move and resize, locked to 9:16, 1:1, 4:5 or 16:9 if you choose a shape.
- **Sign in four steps.** Sign PDF shows one step at a time and finds the place to sign for you. Draw your signature, type it, or take a photo of it, then drag it until it looks right. It's kept for next time only if you ask.
- **Then keep going.** Each result shows how much smaller it got, a before/after slider for images, and the next tools that fit. Every step you chain can be saved as a recipe and rerun on the next file in one go. It comes with three recipes: *Make a Reel or TikTok*, *Share photos safely* and *Photos to a small PDF*.
- **Saving.** In the app, results go straight to `Downloads\Sheetring`, or a folder you choose under *Saved files*, with a *Show in folder* button. In a browser they download as usual.

### Only in the Windows app

These tools use the text recognition built into Windows, so they need the Windows app. Nothing is uploaded and nothing is downloaded.

- **Read text in images & scans.** Copies the words out of photos, screenshots and scanned PDFs. It reads any language you've added in Windows settings.
- **Sort documents.** Drop a pile of scans and PDFs. Sheetring reads each one, works out what it is (passport, ID, driver's licence, pay stub, bank statement, tax slip, bill, lease, receipt, insurance, employment letter, medical, school record), finds expiry dates, and gives you a ZIP sorted into folders, plus `summary.csv`. Each result says which words decided it and how sure it is, and it warns about documents that have expired or expire within three months.
- **Explain a letter.** Drop a letter, bill or official notice. The AI on your computer explains it in plain words: who sent it, what it means, what you need to do and by when. It can answer in 13 languages. Every date and amount in the explanation is looked for in the letter, and any it can't find is flagged at the top. It needs the AI download below.
- **Read a letter to me.** Shows a letter in large print and reads it aloud with the voices in Windows. Deadlines and appointments are shown on top, with the letter's own words, and can be added to your calendar. It needs no AI download, and *Explain a letter* has it too.
- **Fill a form for me.** Drop a fillable PDF form, and Sheetring fills it from your details. It builds your details from your own documents: a passport's machine-readable lines are read by fixed rules and their check digits, and other documents by the AI on your computer, keeping only values printed in them. You tick each detail before it's kept. Each box shows its answer and where it came from, and you can change any of them before saving a filled copy. The AI only says which detail a box asks for; it never writes an answer. Boxes about someone else are always left for you, whether the label says so ("Spouse's family name") or the section does (a plain "Family name" under *Part B – Your spouse*), and so are signatures. Answers already in the form are kept. Dates are written the way each box asks (DD/MM/YYYY, DD-MMM-YYYY, one letter per box…) and date boxes get a date picker. Locked government PDFs that open without a password can be filled. Not supported yet: printed forms with no boxes, and forms made only for Adobe Acrobat Reader (XFA), which Sheetring says it can't fill.

### AI on this computer

Click **AI** at the top of the Windows app to download an AI engine and a model, once. They run on your computer, use the graphics card when there is one, and work offline. Your files never leave the computer. Nothing downloads until you confirm a box that names the file, its size, where it comes from and its licence. Every file is pinned to a fixed address and checked against its SHA-256 checksum before it's used.

| Download | Size | Licence | From |
| --- | --- | --- | --- |
| AI engine: llama.cpp `llama-server`, Vulkan build | 31 MB | MIT | github.com/ggml-org/llama.cpp |
| Qwen3 1.7B (small) | 1.1 GB | Apache 2.0 | huggingface.co/unsloth/Qwen3-1.7B-GGUF |
| Qwen3 4B Instruct (suits most computers) | 2.5 GB | Apache 2.0 | huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF |
| Qwen3 8B (large) | 5.0 GB | Apache 2.0 | huggingface.co/unsloth/Qwen3-8B-GGUF |

Everything is kept in `%USERPROFILE%\.filebench\ai`, and the panel removes it again. The panel suggests the model that suits your computer's memory and graphics card, and has a box to try it. The engine listens on `127.0.0.1` only and stops with the app. *Explain a letter* and *Fill a form for me* use it. Packets come next.

### Use it from AI apps

The Windows app can act as a local tool server for Claude and other AI apps that support MCP (the Model Context Protocol). Then you can ask, for example, “shrink the videos in my Downloads for email” or “sort these scans into folders”, and the AI app runs Sheetring’s tools on your computer.

Click **AI** at the top of the Windows app. It offers to add Sheetring to Claude desktop in one click (it keeps a copy of Claude’s old settings), and shows the command for Claude Code and the settings for other apps:

```
claude mcp add sheetring -- "%LOCALAPPDATA%\Sheetring\sheetring.exe" --mcp
```

How it works: the AI app starts `sheetring.exe --mcp`, which offers two tools, `list_tools` and `run_tool`. Each request is passed to the Sheetring app over a connection that only this computer can open, with a random key from `.filebench\bridge.json`. If Sheetring isn't open, it starts hidden and closes itself after 15 idle minutes. Results are saved to `Downloads\Sheetring`, or to a folder the AI app names, and are never written over an existing file. Tools you drag and click in (Organize PDF, Sign PDF and the like) only work in the window.

Sheetring itself uploads nothing. The AI app sees what it would see anyway: the file paths it passed, the paths of the results, and any text a tool returns (from *Read text in images & scans*, for example).

## The drag ring (Windows)

Start dragging any file on your desktop or in File Explorer. The best tools for that file appear in a ring around the cursor. Drop it on one and Sheetring opens that tool with the file loaded. Drop it on the centre to see every tool, or drag past the ring to carry on as normal.

<p align="center"><img src="docs/drag-ring.png" width="360" alt="The drag ring around a video file: Compress video, Trim video, Convert video, Extract audio, Crop video and Video to GIF, with the file name in the centre"></p>

The ring is a small program of its own ([`ring.cs`](ring.cs)). It starts with Windows and works whether or not Sheetring is open.

**Turning it on.** Click **Turn it on** on the home screen, or **Drag ring** at the top.

- **In the Windows app**, the ring ships inside the app, already built. Sheetring copies it to `%USERPROFILE%\.filebench` and starts it.
- **In the Claude app**, Claude asks once for *full access*. Sheetring then writes `ring.cs` to `%USERPROFILE%\.filebench`, builds it with the C# compiler that comes with Windows (`csc.exe` from .NET Framework 4), so nothing is downloaded, and starts it.

The ring adds itself to *Start with Windows* (a `Sheetring drag ring` value under `HKCU\…\Run`). Its tray icon can pause it, stop it starting with Windows, or quit it.

**How the handoff works.** The ring only reads which files Explorer has selected. It never changes, moves or uploads them. When you drop a file on a tool, the ring:

1. writes the file paths and the tool to `.filebench\inbox.json`;
2. opens Sheetring: the Windows app, whose location it reads from `.filebench\app.txt`, or else the Claude app from its Start menu shortcut.

Sheetring then reads the file and opens the tool. If Sheetring is already open, the same window comes to the front. Sheetring writes `.filebench\tools.json`, which tells the ring which tools to show for each kind of file.

**After an update.** The ring keeps running, and Sheetring replaces it quietly when a new version changes it. In the Claude app, Claude asks for full access again whenever a new version of Sheetring loads. Until then the home screen shows one **Allow** button, which Sheetring needs before it can open files dropped on the ring.

To remove it, click **Drag ring** → **Turn it off**, or run `%USERPROFILE%\.filebench\FilebenchRing.exe --uninstall`, then delete the folder.

## Files

| File | What's in it |
| --- | --- |
| `index.html` | Page, manifest (permissions), script order |
| `core.js` | Shared helpers: library loading, saving, toasts, crop maths |
| `t-letters.js` | Windows app only: the dates in a letter, and reading aloud |
| `t-local.js`, `t-forms.js` | Windows app only: reading text, sorting documents, explaining letters, filling forms |
| `t-media.js`, `t-image.js`, `t-pdf.js`, `t-text.js` | The tools, grouped by kind |
| `t-sign.js` | Sign PDF, step by step |
| `main.js` | Home, tasks, recipes, the tool page, trim and crop editors, results, desktop app, drag ring setup |
| `ring.cs` | The desktop drag ring for Windows |
| `style.css` | All styles |
| `docs/` | Pictures for this README |
| `lib/` | Bundled libraries, so the app works offline. In the browser and Claude versions, each falls back to a CDN copy if the bundled one fails to load. |
| `app/desktop.js` | Windows app only: gives the pages file access through the app's backend, the way the Claude app does |
| `app/bridge.js` | Windows app only: runs tools for AI apps |
| `app/ai.js` | Windows app only: the AI panel (model manager, and the setup for AI apps) |
| `src-tauri/` | Windows app only: the app's backend (Rust, [Tauri](https://tauri.app)), its settings and icons |
| `scripts/build-web.mjs` | Windows app only: copies the pages into `dist/` with bundled fonts, and builds the ring |
| `PRIVACY.md` | Everything Sheetring sends online |

The browser and Claude versions have no build step: these files are served as they are. The Windows app wraps the same files; see [CONTRIBUTING.md](CONTRIBUTING.md) to build it.

### Bundled libraries

[mediabunny](https://github.com/Vanilagy/mediabunny) (MPL-2.0), [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT), [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0), [JSZip](https://github.com/Stuk/jszip) (MIT or GPLv3), [lamejs](https://github.com/zhuker/lamejs) (LGPL-3.0), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).

## Running it locally

Serve the folder over HTTP, for example `python -m http.server`, and open it in a browser. You get the browser version: everything except the desktop drag ring and saving straight to Downloads.

To run the Windows app from source, install Node.js and Rust, then run `npm install` and `npm run dev`.

## Contributing

Bug reports and tool ideas are welcome in [Issues](https://github.com/aliaihub/filebench/issues). To work on the code, see [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). The bundled libraries in `lib/` keep their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
