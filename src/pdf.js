import {
  PDFArray, PDFContext, PDFDict, PDFDocument, PDFName, PDFNull,
  PDFObjectCopier, PDFPage, PDFPageLeaf, degrees
} from 'pdf-lib'

export async function readPDF(data) {
  const pdf = await PDFDocument.load(data, { updateMetadata: false })
  if (pdf.getPageCount() === 0) throw new Error('No pages in this PDF')
  return pdf
}

function withoutInternalLinks(page) {
  const annotations = page.lookup(PDFName.Annots)
  if (!(annotations instanceof PDFArray)) return page
  const keep = annotations.asArray().filter(ref => {
    const item = page.context.lookup(ref)
    if (!(item instanceof PDFDict) || item.lookup(PDFName.of('Subtype')) !== PDFName.of('Link')) return true
    const action = item.lookup(PDFName.of('A'))
    return !item.has(PDFName.of('Dest')) &&
      !(action instanceof PDFDict && action.lookup(PDFName.of('S')) === PDFName.of('GoTo'))
  })
  if (keep.length === annotations.size()) return page
  const clone = page.clone()
  if (keep.length) clone.set(PDFName.Annots, page.context.obj(keep))
  else clone.delete(PDFName.Annots)
  return clone
}

// pdf-lib follows indirect references recursively. Even a web link's /P pointer
// can lead back to the unfiltered page and from there to an omitted page. Use a
// shallow lookup table that lets only explicitly selected pages enter the output.
async function copyBatch(input, result, batch) {
  await input.flush()
  const lookup = PDFContext.create()
  for (const [ref, obj] of input.context.enumerateIndirectObjects()) {
    lookup.assign(ref, obj instanceof PDFPageLeaf ? PDFNull : obj)
  }
  const copier = PDFObjectCopier.for(lookup, result.context)
  const pages = input.getPages()
  return batch.map(({ index }) => {
    const node = copier.copy(withoutInternalLinks(pages[index].node))
    return PDFPage.of(node, result.context.register(node), result)
  })
}

// One copier per source shares fonts and images even when pages interleave.
export async function assemble(pages, sources) {
  if (!pages.length) throw new Error('Choose at least one page')
  const result = await PDFDocument.create()
  result.setProducer('Leafbind / pdf-lib')
  const batches = Map.groupBy(pages, page => page.source)
  const copies = new Map()
  for (const [id, batch] of batches) {
    const input = sources.get(id).pdf
    const copied = await copyBatch(input, result, batch)
    batch.forEach((page, i) => copies.set(page.id, copied[i]))
  }
  for (const page of pages) {
    const copy = copies.get(page.id)
    if (page.angle) copy.setRotation(degrees((copy.getRotation().angle + page.angle) % 360))
    result.addPage(copy)
  }
  return result.save()
}
