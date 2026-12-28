<div align="center">

# Read

## [▶ Open Read](https://wldaniel1919.github.io/one-word-reader/)

**https://wldaniel1919.github.io/one-word-reader/**

Read your PDFs and EPUBs at a pace you choose. No account, and it works offline.

[![The shelf, Flow and Focus](screenshot.png)](https://wldaniel1919.github.io/one-word-reader/)

</div>

## Two ways to read

- **Flow** keeps the whole page in view while a light sets the pace
- **Focus** shows one word at a time

Tap to pause. Press and hold to slow down. In Flow, tap any word to read from there.

Drag the ribbon to move within the chapter you're in, and use the bar under it to change chapters. If a book has no contents list, the app looks for chapter headings itself. A long book with no chapters is split into even parts.

## Read aloud

Tap the speaker. A natural voice is made on your device after one 41 MB download, or you can use your device's own voice with no download. Both are timed to match the words a minute shown, and the words follow along.

## Put it on your phone

1. Open [the app](https://wldaniel1919.github.io/one-word-reader/) in Safari on iPhone, or Chrome on Android.
2. Choose **Add to Home Screen** or **Install app** from the share or browser menu.
3. Open it once from the new icon while you're online. After that it works without a connection.

## Files it opens

PDF, EPUB, TXT, Markdown and HTML. It can't read copy-protected books, Kindle files, or scanned PDFs that have no text layer.

## Privacy

Books, your place and your settings are stored in your own browser. Nothing is uploaded, and nothing else is recorded. Speech is made on the device.

## How it's built

A static web app with no build step. `app.js` is the interface, `engine.js` reads and stores books, and `sw.js` keeps a copy on the device. [PDF.js](https://mozilla.github.io/pdf.js/), [JSZip](https://stuk.github.io/jszip/) and the Literata and Instrument Sans fonts are in `lib/` with their licenses. If you change a file, change `VERSION` in `sw.js` too.

## Credits

Natural voices use [Kitten TTS Nano 0.8](https://huggingface.co/KittenML/kitten-tts-nano-0.8-fp32) by KittenML (Apache 2.0). Changes: the weights and four of its voices are stored at half precision in `voice/kitten.onnx` and `voice/voices.bin`. Pronunciation comes from [phonemizer.js](https://github.com/xenova/phonemizer.js) (Apache 2.0), which contains [eSpeak NG](https://github.com/espeak-ng/espeak-ng) (GPL 3). It runs on [ONNX Runtime Web](https://onnxruntime.ai) (MIT). Licenses are in `voice/`. Speech is computer-generated.
