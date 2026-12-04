# Unwrapped — The Soundstage

A screenshot-to-cinematic music recap, built with vanilla JavaScript, GSAP, Three.js, Vite, and local Tesseract OCR.

## Run

```sh
npm install
npm run dev
```

The first setup downloads the English OCR model. Subsequent runs use the local copy. On this workspace a portable Node runtime is available at `.tools/node-v22.16.0-win-x64/`; it is not committed or required on a machine with Node 22 installed.

```powershell
$env:Path = 'D:\Wrapped\.tools\node-v22.16.0-win-x64;' + $env:Path
npm run dev
```

Use the printed localhost URL. `npm run build` produces the static site in `dist/`; `npm run preview` serves the production build. Serve over HTTP(S), not by opening `index.html` as a file. No service credentials or streaming account connections are required.

## Scope and source integrity

The supplied workspace was empty. There was no existing application to inspect, replace, or preserve. This is a standalone implementation that can be integrated once the original repository is available. Neither reference image was available as an attachment. The clearly labeled example uses the user-provided **2022 transcription**, not a recreation of the missing screenshot or a claim that OCR was run on it.

- The upload pipeline reads one screenshot, retains its original image/text, separates ranked artist and track columns, detects the source year, derives only arithmetic duration equivalents, and opens the story automatically.
- Missing values remain missing; dependent chapters are omitted. An unreadable image produces an error rather than substituted demo data.
- Truncated names and low OCR confidence remain visible for optional correction. `Tyler, The Cre...` and `Here We Go... ...` are preserved verbatim in the example.
- 27,988 minutes = 466 hours and 28 minutes = 19 days, 10 hours and 28 minutes. No track play counts, percentages, streaks, or monthly history are inferred.
- Screenshots and correction state stay in browser memory. A reload discards the session. OCR worker, engine, and language files are served from this site. Image discovery may send artist names to Wikimedia; it never sends screenshots.
- Portrait detection is best effort where the browser provides FaceDetector. A source-image crop editor is available under **Your source → View original screenshot** on every supported browser. No identity is inferred from a crop.
- No platform music API, account connection, or autoplay audio is used.

## Implementation map

| File | Responsibility |
| --- | --- |
| `src/data.js` | Source-preserving model, parser, duration arithmetic, chapter availability |
| `src/extract.js` | On-device OCR, cancellation, progress, uploaded-source provenance |
| `src/artwork.js` | Permitted artist imagery, confidence/provenance, unresolved-title fallbacks |
| `src/stage.js` | Persistent Three.js environment and GSAP camera/particle morphs |
| `src/main.js` | Seven distinct compositions, cinematic timeline, upload/review/navigation |
| `src/style.css` | Desktop and vertical mobile compositions, accessible controls |
| `src/crop.js` | Pointer and keyboard-accessible source portrait selection |
| `src/poster.js` | High-resolution PNG and chapter-sharing exports |
| `scripts/setup-ocr.mjs` | Reproducible local OCR assets and model manifest |

## Controls and accessibility

Previous/next buttons, chapter selection, left/right keys, swipe, pause, replay, skip animation, and static story are available. Space pauses when focus is on the scene; focused buttons retain their normal keyboard action. `R` replays; Escape opens chapter selection or closes a dialog. Reduced-motion preferences start in static mode. No essential content depends on WebGL or animation; WebGL failure leaves the complete HTML story usable.

## Verification

```sh
npm test
npm run test:browser
npm run test:ocr
```

Browser tests require the dev server and Chrome. `CHROME_PATH` overrides the local Windows Chrome path; `TEST_URL` overrides the server URL. `REFERENCE_SCREENSHOT` can supply the actual reference image when available. Default OCR fixtures are explicitly synthetic images of the provided transcription, never represented as the missing reference. Browser screenshots and results are written to `.artifacts/browser/` and `tests/artifacts/`.

OCR is heuristic, not a guarantee for every screenshot layout or language. The implemented model is English. Ambiguous track names remain unresolved and receive original abstract sleeves until the user verifies and supplies their artwork. For external images, reuse permissions and source attribution are retained in `public/artwork-sources.json` and the app’s credits.

Technical references: [Tesseract.js local installation](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md), [GSAP timelines](https://gsap.com/docs/v3/GSAP/Timeline/), [Three.js renderer](https://threejs.org/docs/pages/WebGLRenderer).
