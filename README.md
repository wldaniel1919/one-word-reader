<div align="center">

# One word reader

## [▶ Open the reader](https://wldaniel1919.github.io/one-word-reader/)

**https://wldaniel1919.github.io/one-word-reader/**

Speed-read your PDFs and EPUBs one word at a time. Nothing to install, no account.

[![The reader showing one word with a blue focus letter, above its speed controls](screenshot.png)](https://wldaniel1919.github.io/one-word-reader/)

</div>

## What it does

- Shows one to three words at a time, from 100 to 1,500 words a minute
- Lines every word up on a focus letter just left of its center, in blue, red or no color
- Opens the whole paragraph in a small window, so you can reread it and tap any word to carry on from there
- Goes full screen, on a phone or a computer
- Starts large PDFs after the first pages, while the rest loads
- Removes repeated headers and page numbers, and can skip citations such as (Smith, 2018) or [12]
- Gives hyphenated words twice the time of single words
- Can skim: just the start of each paragraph
- Jumps by sentence, chapter or page, and remembers your place

## Put it on your phone

1. Open [the reader](https://wldaniel1919.github.io/one-word-reader/) in Safari on iPhone, or Chrome on Android.
2. Choose **Add to Home Screen** or **Install app** from the share or browser menu.
3. Open it once from the new icon while you're online. After that it works without a connection.

## Slipstream

[**Open Slipstream**](https://wldaniel1919.github.io/one-word-reader/slipstream/), a redesigned version with three ways to read:

- **Skim** plays the opening of each paragraph and leaves the rest in view
- **Flow** keeps the whole page in view while a light sets the pace
- **Focus** shows one word at a time

![Slipstream's shelf, Skim and Focus screens](slipstream/screenshot.png)

## Files it opens

PDF, EPUB, TXT, Markdown and HTML. It can't read copy-protected books, Kindle files, or scanned PDFs that have no text layer.

## Privacy

Books, your place and your settings are stored in your own browser. Nothing is uploaded, and nothing else is recorded.

## Keys

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left, Right | Back or forward a sentence |
| Up, Down | Change speed by 25 words a minute |
| P | Reread the paragraph |
| F | Full screen |
| Escape | Leave full screen |

## How it's built

A static web app: `index.html`, plus `sw.js`, which keeps a copy on the device. [PDF.js](https://mozilla.github.io/pdf.js/), [JSZip](https://stuk.github.io/jszip/) and the Atkinson Hyperlegible font are in `lib/` with their licenses. Host the folder on any HTTPS site to run your own copy.
