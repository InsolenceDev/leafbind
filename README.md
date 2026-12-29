# Leafbind

[**Open Leafbind**](https://insolencedev.github.io/leafbind/) · [Mobile preview](docs/mobile.png) · [Keyboard shortcuts](#keyboard-shortcuts) · [Run locally](#run-locally)

Merge PDFs, move pages between documents, and download a new PDF in your browser. Leafbind copies page objects directly, so selectable text stays selectable and vector artwork stays sharp.

[![Leafbind showing eight illustrated pages from two field guides, with a page selected from each document](docs/preview.png)](https://insolencedev.github.io/leafbind/)

## Try it in a minute

1. Open the editor. The two illustrated field guides are real PDFs. Click one page from each guide and choose **Export PDF → Selected pages** to make a two-page booklet.
2. Drop in your own PDFs or choose **Add PDFs**. The first successful import replaces both samples. Further imports append pages to the project.
3. Drag thumbnails to rearrange them, or select pages and use the arrow buttons. Shift-click selects a range. Click a file in **Source files** to select all of its pages.
4. Export the whole project, the selection, or page numbers such as `1, 3-5, 8`. Numbers match the current thumbnail order. Overlapping ranges are combined.

The magnifier beside each page opens a large preview. Use the left and right arrow keys to flip through it.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Select all / clear selection | Ctrl or ⌘ + A / Esc |
| Move earlier / later | Alt + ← / → |
| Rotate clockwise | R |
| Duplicate | D |
| Remove | Delete |
| Undo / redo | Ctrl or ⌘ + Z / Ctrl or ⌘ + Shift + Z |

## How it works

- [PDF.js](https://github.com/mozilla/pdf.js) renders thumbnails close to the viewport, with up to three renders at a time. Scrolling away releases the canvases.
- Each output page references a source file and page number, with its own rotation. The last 50 edits can be undone, including file imports after the sample project.
- [pdf-lib](https://github.com/Hopding/pdf-lib) copies pages in batches by source so they can share fonts and images. Leafbind then inserts them in their final order.
- The static site serves its own scripts, fonts, worker, and sample files. Processing happens in the browser tab. Your input files are never uploaded or overwritten.

## Limits

Use a current browser and unencrypted PDFs. A project allows up to 2,000 pages and 120 MiB of input files, including files retained for undo. Available browser memory can limit large scans further.

Leafbind removes internal page links when copying pages and keeps ordinary web links. Bookmarks, form functionality, document-level metadata, and signatures may be lost. **Use a dedicated redaction tool for sensitive information.** Shared resources and hidden data can remain in an exported PDF even after you remove pages.

Keep your originals and check the output before sharing. Download your work before refreshing or closing the tab. To start over, use the reset button beside **Source files**.

## Run locally

Use a current Node.js 24 release and npm.

```sh
npm ci
npm run dev
```

Open [localhost on port 4173](http://127.0.0.1:4173/). Set `PORT` to use another port. To deploy, run `npm run build` and serve the contents of `dist/` over HTTP or HTTPS. The PDF worker and ES modules need a web server.

## Verify

```sh
npm test
npm run build
npx playwright-core install chromium
npm run test:browser
```

The browser test uses installed Edge on Windows and Playwright Chromium elsewhere. Set `BROWSER_CHANNEL` to override the channel. Set `BASE_URL` to a deployed site with a trailing slash to test it instead of the local build.

The suite imports two generated PDFs and a malformed file, edits the valid pages, downloads three PDFs, and uses PDF.js to check their text, order, and rotation. It also checks six viewport widths and runs axe on desktop and mobile. Add `-- --preview` to the browser test to regenerate the desktop and mobile previews.

## License

Leafbind is [MIT licensed](LICENSE). See [third-party notices](THIRD_PARTY.md) for the PDF engines, bundled components, and Plus Jakarta Sans.
