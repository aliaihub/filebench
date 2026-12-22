# Contributing

Thanks for helping. Bug reports, tool ideas and pull requests are all welcome.

## Running it in a browser

The tools need no build step and no dependencies. Serve the folder and open it in a browser:

```
python -m http.server 8000
```

Then go to http://localhost:8000. You get the browser version: every tool works. The desktop-only parts (the drag ring and saving straight to `Downloads\Sheetring`) need the Windows app or the Claude desktop app.

## Running the Windows app

The Windows app wraps the same pages in a [Tauri](https://tauri.app) window. You need [Node.js](https://nodejs.org) and [Rust](https://rustup.rs) (with the MSVC build tools that rustup offers to install).

```
npm install
npm run dev        # build the pages and the ring, then open the app
npm run build      # make the installer in src-tauri\target\release\bundle\nsis
```

Both commands first run `scripts/build-web.mjs`. It copies the pages into `dist/` with the fonts bundled, adds `app/desktop.js`, and builds the drag ring into `src-tauri/resources/`.

If a folder named `filebench-pro` sits next to this one (or `FILEBENCH_PRO` names one), the build also adds the extra tools in its `tools/` folder (`p-*.js` and `p-*.css`): the Sheetring Pro tools, which stay locked until a licence key is entered (`src-tauri/src/licence.rs`). Without it, the build is the open-source Sheetring. Official releases fetch that folder with a read-only key (see `.github/workflows/release.yml`).

`npm run build` signs the update files, so it needs the update key in an environment variable:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$HOME\.tauri\filebench-updater.key" -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
npm run build
```

Only the maintainer has that key. To build without it, set `"createUpdaterArtifacts": false` in `src-tauri/tauri.conf.json` and don't commit that change.

**Releasing.** Raise the version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`, then push a tag such as `v0.2.0`. The Release workflow builds the installer and opens a draft release with `latest.json`. Publishing the release is what makes installed copies offer the update. The workflow needs the repository secret `TAURI_SIGNING_PRIVATE_KEY`.

## The drag ring on its own

To try the ring program on its own on Windows, build it with the C# compiler that comes with Windows:

```
%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /optimize /out:FilebenchRing.exe /r:Microsoft.CSharp.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Core.dll ring.cs
FilebenchRing.exe --render ring.png "C:\some\file.mp4"
```

`--render` draws the ring for those files to a picture without installing anything. `ring.cs` must stay C# 5, the version that compiler understands.

## Making a change

- Keep the pages dependency-free: plain HTML, CSS and JavaScript, served as is. New libraries go in `lib/` with an entry in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Files never leave the user's computer. Don't add uploads, analytics or remote calls. Anything new that goes online must be added to [PRIVACY.md](PRIVACY.md) first.
- A new tool goes in the `t-*.js` file for its kind. Give it a plain name that says what it does ("Compress video", not "Video optimizer").
- If you change `ring.cs`, raise `RING_VERSION` in `main.js` so installed rings update themselves.
- Treat anything from inside a file (ZIP entry names, PDF text, metadata) as untrusted.
- AI apps run tools through `app/bridge.js`. A new tool works there by itself if it has a `run` (files) or `fn` (text) and options described in `opts`. To try the server, start `sheetring.exe --mcp` from an MCP client, or run `claude mcp add`.
- The AI downloads are pinned in `CATALOGUE` in `src-tauri/src/ai.rs`: an exact address, size and SHA-256 for each file. To move to a newer engine build or model, take the size and checksum from the GitHub release (`digest`) or the Hugging Face file list (`lfs.oid`), never from a download you made yourself, and update the tables in README.md and THIRD_PARTY_NOTICES.md.
- Form filling (`t-forms.js`): the details a form can ask for are listed in `KEYS`, each with the label rules that find it. The AI only maps a box to a key, and its answers pass the same `allowed()` check as the rules, so boxes about other people and signatures are never filled. Boxes under a section heading about someone else (`about()` in `readForm`) are treated the same way. Add a test form for any new rule; the cases real forms throw at it (spouse sections, children tables, letter-by-letter boxes, radio buttons with values like `0`/`1`, code dropdowns, locked PDFs) all need covering.
- Features use AI through `FB.ai.ask(prompt, { system })` (`app/ai.js`). Check `FB.ai.ready()` first, and offer the AI panel when no model is downloaded.
- A desktop feature the pages need goes in both places: `app/desktop.js` plus a command in `src-tauri/src/main.rs` for the Windows app, and the existing Claude path in `main.js`.

Before opening a pull request, run `node --check` on the JavaScript files you changed, and `cargo check` in `src-tauri` if you changed Rust. Try the tool you touched with a real file, and say in the PR what you tested.
