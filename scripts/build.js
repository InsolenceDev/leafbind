import { cp, mkdir, copyFile, writeFile } from 'node:fs/promises'
import { makeSamples } from './samples.js'

await mkdir('dist/vendor', { recursive: true })
await cp('src', 'dist', { recursive: true })
await cp('licenses', 'dist/licenses', { recursive: true })
await copyFile('LICENSE', 'dist/licenses/leafbind.txt')
await copyFile('THIRD_PARTY.md', 'dist/licenses/THIRD_PARTY.md')
await copyFile('node_modules/pdf-lib/dist/pdf-lib.esm.min.js', 'dist/vendor/pdf-lib.js')
await copyFile('node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  'dist/vendor/jakarta.woff2')
for (const name of ['pdf', 'pdf.worker', 'pdf.renderer']) {
  await copyFile('node_modules/pdfjs-dist/build/' + name + '.min.mjs', 'dist/vendor/' + name + '.mjs')
}
for (const name of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  await cp('node_modules/pdfjs-dist/' + name, 'dist/vendor/' + name, { recursive: true })
}
// Bundle the small sample documents together so opening them requires no PDF viewer.
await writeFile('dist/samples.js', 'export default ' + JSON.stringify(await makeSamples()) + '\n')
console.log('Leafbind built in dist/')
