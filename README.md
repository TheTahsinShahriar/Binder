<div align="center">

<img src="app-icon.svg" width="112" alt="">

# Binder

Read and save Scribd documents. An unofficial, open-source app.

No ads, no account. Saved documents open offline, and their text is searchable.

[![Windows](https://img.shields.io/badge/Download-Windows-2447d8?style=for-the-badge)](https://github.com/TheTahsinShahriar/Binder/releases/latest/download/Binder-windows-x64-setup.exe)
[![macOS](https://img.shields.io/badge/Download-macOS-16213a?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/TheTahsinShahriar/Binder/releases/latest/download/Binder-macos-universal.dmg)
[![Linux](https://img.shields.io/badge/Download-Linux-e8a400?style=for-the-badge&logo=linux&logoColor=white)](https://github.com/TheTahsinShahriar/Binder/releases/latest/download/Binder-linux-x86_64.AppImage)
[![Android](https://img.shields.io/badge/Download-Android-2e8b57?style=for-the-badge&logo=android&logoColor=white)](https://github.com/TheTahsinShahriar/Binder/releases/latest/download/Binder-android.apk)

[All releases and formats](https://github.com/TheTahsinShahriar/Binder/releases)

<img src="docs/screenshot.png" width="720" alt="The Binder library in dark mode, with saved documents shown as covers">

</div>

## Install with one command

Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/TheTahsinShahriar/Binder/main/install.ps1 | iex
```

macOS and Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/TheTahsinShahriar/Binder/main/install.sh | sh
```

On Android, download the APK and allow installs from your browser.

The builds are not signed by Microsoft or Apple. If you use the download buttons,
Windows SmartScreen asks you to choose **More info**, then **Run anyway**. On
macOS, open **System Settings**, then **Privacy & Security**, and choose **Open
Anyway**.

## Use

Copy a document or profile link, then press <kbd>Ctrl</kbd>+<kbd>V</kbd> (or
<kbd>⌘</kbd>+<kbd>V</kbd>) in the app. You can also drag links onto the window.

- The text in the PDF is real text, set in the document's own fonts.
- Scanned pages are smoothed and enlarged to about 230 DPI, so letters stay
  clean when you zoom in. Other images are copied without re-encoding.
- Read a document online without saving it, or read saved ones offline. Binder
  remembers your page.
- Collect documents into playlists.
- You can retry or cancel any download.
- A profile link saves everything the profile has published. Downloading starts
  while the list is still loading, and resumes if you close the app.
- Saved documents stay in your history, shown as covers.
- Dark, with colour from the cover of whatever is downloading.
- On Android, share a Scribd link to Binder from any app.
- Paste a profile to see its documents, then download them all or pick some. Each profile gets its own folder.
- Library with search, sorting and CSV export. Import a list of links.
- Trims the white frame many uploads put around the cover page, without resampling it.
- Pause, resume and reorder the queue, and choose how many run at once.

## Command line

Needs [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install -g https://github.com/TheTahsinShahriar/Binder/releases/latest/download/binder-cli.tgz
binder https://www.scribd.com/document/123456789/Title -o ~/Documents
```

It builds PDFs with the same code as the app. Run `binder --help` for options.

## Limits

- Only pages Scribd shows publicly can be saved. Binder does not get around
  logins or paywalls.
- Some documents are uploaded as page scans. Their PDF is as sharp as the scan,
  and the text cannot be searched.

Download only what you have the right to keep. Binder is an unofficial app, not affiliated
with Scribd Inc.

## Develop

Needs Node.js 22+, Rust and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run dev        # run the app
npm run build      # build installers
npm run build:cli  # build the command-line tool
```

`src/lib/scribd.ts` reads the Scribd page and `src/lib/pdf.ts` writes the PDF.

Pushes to `main` release automatically from commit messages: `fix:` and `perf:`
bump the patch version, `feat:` the minor, `feat!:` the major.

## License

[GPL-3.0](LICENSE)
