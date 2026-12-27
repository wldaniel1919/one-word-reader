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

## Read aloud

Tap the speaker. A natural voice is made on your device after one 140 MB download, at 110 to 400 words a minute, with the words following along. Your device's own voice also works, with no download.

## Put it on your phone

1. Open [the app](https://wldaniel1919.github.io/one-word-reader/) in Safari on iPhone, or Chrome on Android.
2. Choose **Add to Home Screen** or **Install app** from the share or browser menu.
3. Open it once from the new icon while you're online. After that it works without a connection.

## Files it opens

PDF, EPUB, TXT, Markdown and HTML. It can't read copy-protected books, Kindle files, or scanned PDFs that have no text layer.

## Privacy

Books, your place and your settings are stored in your own browser. Nothing is uploaded, and nothing else is recorded. Speech is made on the device. The voice download comes from Hugging Face.

## How it's built

A static web app with no build step. `app.js` is the interface, `engine.js` reads and stores books, and `sw.js` keeps a copy on the device. [PDF.js](https://mozilla.github.io/pdf.js/), [JSZip](https://stuk.github.io/jszip/) and the Literata and Instrument Sans fonts are in `lib/` with their licenses. If you change a file, change `VERSION` in `sw.js` too.

## Credits

Natural voices use [Pocket TTS](https://huggingface.co/kyutai/pocket-tts) by Kyutai (CC BY 4.0) in KevinAHM's [ONNX version](https://huggingface.co/KevinAHM/pocket-tts-onnx) (CC BY 4.0). `voice/worker.js` is adapted from their [web demo](https://huggingface.co/spaces/KevinAHM/pocket-tts-web) (Apache 2.0). Changes: `voice/main.onnx` is the language model's graph rewritten to keep only the state it needs, with the original weights, and the voice files are stored at half precision. Voices: Alba by Alba MacKenna (CC BY 4.0); Azelma, Eponine and Fantine from the [VCTK corpus](https://datashare.ed.ac.uk/handle/10283/3443) (CC BY 4.0); Javert and Marius from the [Unmute Voice Donation Project](https://unmute.sh/voice-donation) (CC0). It runs on [ONNX Runtime Web](https://onnxruntime.ai) (MIT). Speech is computer-generated and isn't a recording of these people.
