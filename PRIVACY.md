# What Sheetring sends online

Sheetring works on your own computer. Your files, and anything taken from them, never leave it.

This page lists every time Sheetring connects to the internet. If something isn't on this list, Sheetring doesn't do it.

## The Windows app

| When | Where to | What is sent | Can you turn it off? |
| --- | --- | --- | --- |
| A few seconds after the app opens, and when you click **Check again** or **Check now** at the bottom of the window | GitHub (`github.com/aliaihub/filebench/releases`) | A request for the latest version number. GitHub sees your IP address and the request, as with any download. No file, file name or usage data is sent. | Yes. Updates are only offered, never installed without your click. |
| When you click **Restart to update** | GitHub | A download of the new installer. The app checks its signature before installing it. | Don't click it. |
| Only when you confirm a download in the **AI** panel | GitHub (the AI engine) and Hugging Face (models) | A request for that one file. The site sees your IP address, as with any download. No file, file name or usage data is sent. The file is checked against its checksum before it's used. | Yes. Nothing downloads unless you confirm it, and the AI features are optional. |

That's all. In particular:

- **No account, no analytics, no tracking, no crash reports.**
- **Fonts and helper libraries ship inside the app.** The app's security settings block it from loading anything from the web, so a page can't quietly fetch something either.
- **Reading text and sorting documents stay on your computer.** *Read text in images & scans* and *Sort documents* use the text recognition built into Windows. No AI service is called and nothing is downloaded. Sorting uses written rules, and each result says which words decided it.
- **Explaining a letter stays on your computer.** The letter is read by Windows and explained by the AI model on your computer. Neither the letter nor the explanation is sent anywhere.
- **Reading aloud stays on your computer.** Sheetring only uses voices installed on this computer. Windows can also offer online voices, which send the words to Microsoft; Sheetring never uses those.
- **Your details for forms stay on your computer.** *Fill a form for me* keeps them in `%USERPROFILE%\.filebench\profile.json`, a plain file only you and the programs you run can read. Delete it to remove them. They're never sent anywhere.
- **Your signature stays on your computer.** *Sign PDF* keeps it for next time only if you tick the box, inside the app's own storage on this computer. **Delete it from this computer** removes it. It's never sent anywhere.
- **AI models run on your computer.** The AI engine listens on `127.0.0.1` only, so no other computer can reach it, and it never goes online. What you ask it, and the documents it reads, stay on the computer.
- **The AI server stays on your computer.** When an AI app starts `sheetring.exe --mcp`, it reaches the Sheetring app over a connection that only this computer can open (`127.0.0.1`), protected by a random key. Sheetring sends nothing anywhere. The AI app you connected sees the file paths it passes, the paths of the results, and any text a tool returns, and does with them whatever that app does. Check its own privacy policy.
- **Sheetring Pro licence keys are checked on your computer.** The key carries a digital signature the app checks by itself, so entering one sends nothing anywhere. It's kept in `%USERPROFILE%\.filebench\licence.txt`; the tool's **Remove the key from this computer** link deletes it.
- **What Sheetring Pro remembers stays on your computer**, in plain files in `%USERPROFILE%\.filebench` that you can delete: `trial.json` counts the files you saved with the free trial, by a fingerprint and never by name; `statement-rules.json` and `categories.json` hold the names and categories you chose; `client-now.json` says which client was open last; `backup.json` says when and where the last backup of client folders was saved, and lets the app notice a mistyped password. The password itself isn’t kept. Lists you make, and the text of files you ask a tool to remember, are kept there too, and aren’t locked.
- **Client folders and the family binder stay on your computer.** They're ordinary folders, `%USERPROFILE%\Sheetring Clients` and `%USERPROFILE%\Sheetring Binder`, with copies of the files you add. They aren't locked: anyone who can use your Windows account can read them. Only a binder you save with a password, and a backup of client folders that you lock with a password, are locked. A backup goes to the folder you choose and nowhere else. Delete a folder to remove everything in it.
- **Checking a message for a scam stays on your computer.** The message isn't kept or sent, and its links are never opened.
- **The folders you choose for saved files** are kept in `%USERPROFILE%\.filebench\saving.json`, a plain file on your computer. Without it, the usual folders are used.
- **The drag ring never goes online.** It only reads which files you've selected and writes a small note (`%USERPROFILE%\.filebench\inbox.json`) for the app.

To stop the check when the app opens, create an empty file named `no-updates` in `%USERPROFILE%\.filebench`, for example by running this in PowerShell:

```powershell
New-Item "$env:USERPROFILE\.filebench\no-updates" -ItemType File
```

A switch in the app is planned.

## The Claude desktop app and the web version

- The tools load their helper libraries from the `lib/` folder that ships with Sheetring. If a build is missing that folder, they fall back to the same pinned versions on jsDelivr or cdnjs.
- The page loads the Inter fonts from Google Fonts.
- Files are processed in the page. Nothing is uploaded.

## Changes

When a future version adds anything to this list, such as downloading an on-device AI model the first time you use a feature, it will appear here first. The app will also ask you before downloading.
