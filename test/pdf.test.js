import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, PDFName, PDFPageLeaf, PDFString, degrees } from 'pdf-lib'
import { readPDF, assemble } from '../src/pdf.js'
import { slots } from '../src/model.js'
import { makeSamples } from '../scripts/samples.js'

test('preserve native dimensions and existing rotation when merging and duplicating', async () => {
  const a = await PDFDocument.create()
  a.addPage([310, 420]).setRotation(degrees(270))
  a.addPage([320, 440])
  const b = await PDFDocument.create()
  b.addPage([590, 810])
  const sources = new Map([[1, { pdf: a }], [2, { pdf: b }]])
  const [first, second] = slots(1, 2)
  const [other] = slots(2, 1)
  const [copy] = slots(1, 1)
  const bytes = await assemble([second, other, first, { ...copy, angle: 90 }], sources)
  const output = await readPDF(bytes)
  const dimensions = output.getPages().map(p => [p.getWidth(), p.getHeight(), p.getRotation().angle])
  assert.deepEqual(dimensions, [[320, 440, 0], [590, 810, 0], [310, 420, 270], [310, 420, 0]])
  assert.equal(a.getPage(0).getRotation().angle, 270)
})

test('extraction drops internal links without copying their targets or changing the source', async () => {
  const input = await PDFDocument.create()
  const page = input.addPage()
  const appendix = input.addPage()
  appendix.drawText('Omitted appendix')
  const url = 'https://example.org/guide'
  const link = { Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 100, 20], P: page.ref }
  const dest = [appendix.ref, 'Fit']
  const { context } = input
  const annotations = [
    { ...link, Dest: dest },
    { ...link, A: context.register(context.obj({ S: 'GoTo', D: dest })) },
    { ...link, A: { S: 'URI', URI: PDFString.of(url) } }
  ]
  const refs = annotations.map(item => context.register(context.obj(item)))
  page.node.set(PDFName.Annots, context.register(context.obj(refs)))
  const pdf = await readPDF(await input.save())
  const sources = new Map([[1, { pdf }]])
  const output = await readPDF(await assemble(slots(1, 1), sources))

  // A PDF viewer only counts visible pages. Check the underlying objects, too.
  const leaves = output.context.enumerateIndirectObjects().filter(([, obj]) => obj instanceof PDFPageLeaf)
  assert.equal(leaves.length, 1)
  const retained = output.getPage(0).node.Annots()
  assert.equal(retained.size(), 1)
  const action = retained.lookup(0).lookup(PDFName.of('A'))
  assert.equal(action.lookup(PDFName.of('URI')).decodeText(), url)
  assert.equal(pdf.getPage(0).node.Annots().size(), 3)
  assert.equal((await readPDF(await assemble(slots(1, 2), sources))).getPageCount(), 2)
})

test('reject empty selections and malformed input', async () => {
  await assert.rejects(assemble([], new Map()), /Choose/)
  await assert.rejects(readPDF(new Uint8Array(5)))
})

test('both field guides can be parsed and bound together', async () => {
  const samples = await makeSamples()
  assert.equal(samples.length, 2)
  const sources = new Map()
  const pages = []
  for (const { name, data } of samples) {
    const pdf = await readPDF(Buffer.from(data, 'base64'))
    assert.equal(pdf.getPageCount(), 4)
    sources.set(name, { pdf })
    pages.push(...slots(name, pdf.getPageCount()))
  }
  const book = await readPDF(await assemble(pages, sources))
  assert.equal(book.getPageCount(), 8)
})
