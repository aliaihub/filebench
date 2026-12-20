# Changelog

## Unreleased

- **Filebench Pro:** some tools are now marked Pro. They show what they do and unlock with a licence key, checked on your computer with nothing sent online. The free tools stay free.
- **Sort documents** also recognises credit reports, reference letters, gift letters and purchase agreements.

## 0.1.0 (first release)

The first Windows app. Everything runs on your own computer; nothing you open is uploaded.

- **83 file tools** for video, audio, images, PDFs and text, in a desktop window, with results saved to `Downloads\Filebench`.
- **The drag ring:** start dragging a file anywhere on Windows and the tools that fit it appear around it. Included in the installer, no permissions needed.
- **Read text** from scans and photos, and **sort documents** into folders by kind, with Windows' built-in text recognition.
- **AI on your computer**, downloaded once from the AI panel after you confirm each file: an AI engine plus a choice of three models, checked against fixed checksums, using the graphics card when there is one.
- **Explain a letter:** what a letter or official notice means and what you need to do by when, in 13 languages, with every date and amount checked against the letter.
- **Fill a form for me:** fills fillable PDF forms from your own details, read from your passport and other documents, and shows where each answer came from. Boxes about other people and signatures are left for you.
- **For AI apps:** Claude and other MCP apps can run Filebench's tools on your computer through `filebench.exe --mcp`.
- **Updates:** the app offers new versions itself; updates are signed.

Known limits: the installer isn't code-signed yet (Windows SmartScreen asks once); printed forms with no fillable boxes and Adobe-only (XFA) forms can't be filled yet.
