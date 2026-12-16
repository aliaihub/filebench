# Contributing

Thanks for helping. Bug reports, tool ideas and pull requests are all welcome.

## Running it

There's no build step and no dependencies to install. Serve the folder and open it in a browser:

```
python -m http.server 8000
```

Then go to http://localhost:8000. You get the browser version: every tool works. The desktop-only parts (the drag ring and saving straight to `Downloads\Filebench`) need the Claude desktop app.

To try the drag ring program on its own on Windows, build it with the C# compiler that comes with Windows:

```
%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /optimize /out:FilebenchRing.exe /r:Microsoft.CSharp.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Core.dll ring.cs
FilebenchRing.exe --render ring.png "C:\some\file.mp4"
```

`--render` draws the ring for those files to a picture without installing anything. `ring.cs` must stay C# 5, the version that compiler understands.

## Making a change

- Keep it dependency-free: plain HTML, CSS and JavaScript, served as is. New libraries go in `lib/` with an entry in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Files never leave the user's computer. Don't add uploads, analytics or remote calls.
- A new tool goes in the `t-*.js` file for its kind. Give it a plain name that says what it does ("Compress video", not "Video optimizer").
- If you change `ring.cs`, raise `RING_VERSION` in `main.js` so installed rings rebuild themselves.
- Treat anything from inside a file (ZIP entry names, PDF text, metadata) as untrusted.

Before opening a pull request, run `node --check` on the JavaScript files you changed. Try the tool you touched in a browser with a real file, and say in the PR what you tested.
