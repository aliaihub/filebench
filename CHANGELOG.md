# Changelog

## 0.4.0

**A month of bookkeeping, on one page.** Drop in a client's bank statements and receipts together, answer what Sheetring isn't sure about, and save one spreadsheet. Everything stays on your computer.

**New in Sheetring Pro:**

- **Do a month's books.** Statements and receipts are sorted, read, given categories and matched on one page. The GST/HST return and the year-end package follow from the same work.
- **Invoices.** Make PDF invoices with your logo and the right tax for the customer's province, and see who still has to pay.
- **Monthly checklist** shows what's still missing for each client.
- **Year-end package** gathers what the accountant needs into one folder.
- **Mileage log** for business driving, by vehicle and year.
- **Deadlines** puts every date from your documents in one list.
- **Ask your files** finds an answer in folders you choose and shows the page it's on. Some questions need the optional AI, which runs on your computer.
- **Back up client folders** to one file, with or without a password, and restore them. Restoring never replaces a file you have.

**Better in Sheetring Pro:**

- **Categories for Canadian shops** are filled in without AI. Names it doesn't know stay blank, and one button takes you to them.
- **More Canadian bank layouts** are read, including some French ones. A statement that ended in April could lose its end date. That's fixed.
- **Worn, faint and creased receipts** are read better, and a total it can't be sure of is marked for a look.
- **A receipt can be split** between categories, with a private part.
- Client files are now saved in the client's own **Reports** folder.

**For everyone:**

- **Word to PDF** is a new free tool. It doesn't need Word.
- **Easier to start.** Sheetring asks what you do and lets you tick the tools you want. The list at the side shows only those. The rest are one click away, and you can change them at any time.
- **Search understands everyday words**, and tools have plainer names.
- **The wrong kind of file** now gets a note about what to do instead.
- **Choose where saved files go.** Every place is listed under **Saved files**.
- **Fill a form for me** leaves boxes about a joint holder, co-applicant or parent for you.

## 0.3.1

**Receipts to Excel and Bank statements to Excel now handle hundreds of files at once.**

- Photos of receipts are read about four times faster, and the window no longer freezes while they are.
- Adding hundreds of photos without choosing a client no longer fills the computer's memory.
- Fewer receipts need a look: amounts that Windows reads as "9 • 87" are understood, and short lines are missed less often.

## 0.3.0

**Filebench is now called Sheetring.** It's the same app with a new name, made by the same people. Updating replaces the old app, so you won't have two. If you pinned it to the taskbar, pin it again.

- Your settings, tools, licence key and free trials carry over.
- Client folders and a family binder you already have stay where they are, under their old names.
- New files are saved in `Downloads\Sheetring`. What's in `Downloads\Filebench` stays there, and **Saved files** shows both.
- If you added Filebench to Claude desktop, Sheetring moves that entry to the new app. For Claude Code, run `claude mcp remove filebench`, then add it again from the **AI** panel.

## 0.2.2

- **See your version, and whether there’s a newer one.** A strip along the bottom of the window always shows both, and turns red when an update is ready. **Check again** looks right away. Before, the offer was a message that was gone after six seconds.

## 0.2.1

**If you use the application packet (Pro), please update.** In 0.2.0 a Social Insurance Number could stay readable in a packet when a page held it in a picture or a form box as well as in the text. That's fixed. Check packets you made with 0.2.0 before you send them again.

**New in Filebench Pro.** You can try all of these before you have a key, and everything stays on your computer:

- **Bank statements to Excel**, CSV, QuickBooks or Xero files, with a check that every statement adds up.
- **Receipts to Excel**, or as bills for QuickBooks and Xero, or as copies with clear file names.
- **Client folders** keep each client's lists, files and categories, so you can close Filebench and carry on later.
- **Match receipts to bank** shows which payments have no receipt.
- **GST/HST summary** adds up the tax you can claim back for each return.
- **Is this a scam?** checks a message for warning signs. The check itself is free.
- **Family binder** puts what your family needs in an emergency in one place, to print or to lock with a password.

**For everyone:**

- **Choose your tools.** The first time it opens, Filebench asks what you'll use it for and puts about eight tools on the main window. Add, remove or reorder them with **Edit**, or show every tool as before. Everything else stays under **All tools**, in search and in the suggestions for a dropped file.
- **Keep it simple.** Four big buttons with plain names, larger text, and settings folded away, for anyone who wants less on the screen.
- **Easier to follow.** A dropped file now gets a short list of big choices, your own tools first. **Start over** picks a new set at any time, and search understands phrases such as “join pdf”. **Explain a letter** says it needs a download before you add a letter.
- **Sign PDF, step by step.** Document, signature, place, save: one thing on the screen at a time. Filebench finds the place to sign and offers to put your signature there. Draw it, type it in any alphabet, or take a photo of it. Add the date, text or a tick, then drag anything to move or resize it. Photos of a paper can be signed too. Your signature is only kept for next time if you ask.
- **Fixed:** signatures on turned or cropped pages now land where you put them.
- **Read a letter to me.** Large print, read aloud by the voices in Windows, with each sentence marked as it's read. Works offline and needs no AI download.
- **Important dates.** Letters now show their deadlines and appointments on top, with the letter's own words, and add them to your calendar with reminders. A date that can be read two ways is asked about, not guessed. Also in **Explain a letter**.
- **Fixed:** reading a PDF no longer stops while the window is minimised.
- **Saved files.** A new page lists what's in your `Downloads\Filebench` folder, newest first. Click a file to open it, or show it in its folder.
- **iPhone photos (HEIC) open** in the image tools, using the decoder built into Windows.
- **Fixed:** a file you had just used could be added again when you reopened the same tool.
- **Fixed:** PDFs from phone photos come out the right way up, and images with the wrong file ending still open.
- **Fixed:** watermarks and page numbers land in the right place on turned or cropped pages, long ones shrink to fit, and any alphabet works.
- **Fixed:** removing a PDF password keeps the form boxes. Forms can be corrected and saved again, and answers in any alphabet are kept.
- **Fixed:** clearing a PDF’s details now removes all of them, including dates and hidden copies.
- **Fixed:** blur and pixelate in **Redact** only ever draw average colours. Black box is still the one to use for passwords, ID and card numbers.
- **Fixed:** surround sound keeps the voices when it’s turned into MP3, AIFF files open, and overlapping subtitles all show.
- **Fixed:** long numbers in JSON and CSV keep every digit, link cleaning leaves other links alone, and word counts work in every language.
- **Fixed:** damaged, empty or locked files now get a clear message in every tool.
- **Fixed:** a very long note in **Sign PDF** is no longer cut off. Its letters get smaller so all of it fits.
- **Fixed:** a deadline without a year, when this year’s day has already passed, is asked about instead of guessed.

## 0.2.0

The first version with **Filebench Pro**. The free tools stay free and nothing changes about them.

- **Filebench Pro tools** carry a Pro label. Until you enter a licence key they show what they do; the key is checked on your computer, and nothing is sent online.
- **Build an application packet** (Pro): say what you're applying for (renting a home or getting a mortgage, in Canada). Filebench finds the documents in your folders, tells you what's missing, expired or too old, blacks out your SIN, and makes one PDF with a checklist page, under the size limit you choose. Everything stays on your computer.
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
