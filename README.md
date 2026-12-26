<div align="center">

# Read

## [▶ Open Read](https://wldaniel1919.github.io/one-word-reader/)

**https://wldaniel1919.github.io/one-word-reader/**

Skim, flow or focus through your PDFs and EPUBs. No account, and it works offline.

[![The shelf, the reading page and the chapter list](screenshot.png)](https://wldaniel1919.github.io/one-word-reader/)

</div>

## Three ways to read

- **Skim** plays the opening of each paragraph and leaves the rest in view
- **Flow** keeps the whole page in view while a light sets the pace
- **Focus** shows one word at a time

Tap to pause. Press and hold to slow down. In Skim and Flow, tap any word to read from there.

Move between chapters with the bar under the ribbon. If a book has no contents list, the app looks for chapter headings itself.

## Put it on your phone

1. Open [the app](https://wldaniel1919.github.io/one-word-reader/) in Safari on iPhone, or Chrome on Android.
2. Choose **Add to Home Screen** or **Install app** from the share or browser menu.
3. Open it once from the new icon while you're online. After that it works without a connection.

## Files it opens

PDF, EPUB, TXT, Markdown and HTML. It can't read copy-protected books, Kindle files, or scanned PDFs that have no text layer.

## Privacy

Books, your place and your settings are stored in your own browser. Nothing is uploaded, and nothing else is recorded.

## How it's built

A static web app with no build step. `app.js` is the interface, `engine.js` reads and stores books, and `sw.js` keeps a copy on the device. [PDF.js](https://mozilla.github.io/pdf.js/), [JSZip](https://stuk.github.io/jszip/) and the Literata and Instrument Sans fonts are in `lib/` with their licenses. If you change a file, change `VERSION` in `sw.js` too.
