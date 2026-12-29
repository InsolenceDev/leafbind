# Open-source components

The build copies the browser distributions from the packages pinned in `package-lock.json`.
These components keep their own licenses.

- [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1, MIT. Leafbind uses the prebuilt ES module to assemble PDF objects. The bundle includes @pdf-lib/standard-fonts, @pdf-lib/upng, pako and tslib. Their licenses are included here.
- [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438, Apache-2.0. Leafbind uses the browser build, renderer and worker for previews. The accompanying character maps, fonts, ICC profiles, and WebAssembly helpers ship with their own notices alongside those files in `vendor/`.
- [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) by the Plus Jakarta Sans Project Authors, SIL Open Font License 1.1. The Latin variable font is distributed by Fontsource.

Leafbind’s editing model, interface, icons, sample PDFs and illustrations are original to this project.
