import { History, slots, shift, insert, rotate, duplicate, filename, pageRange } from './model.js'
import { readPDF, assemble } from './pdf.js'
import { openPreview, renderPage, thumbnails } from './preview.js'
import { icon } from './icons.js'

const $ = id => document.getElementById(id)
const history = new History()
const sources = new Map()
const pictures = thumbnails(sources)
const labels = ['#167f68', '#cb4564', '#3d53ca', '#a9561c', '#8e40b1']
const counts = n => n + (n === 1 ? ' page' : ' pages')
const MAX_PAGES = 2000
const MAX_BYTES = 120 * 1024 * 1024
let busy = false
let sample = false
let serial = 0
let anchor
let notice
let dragging = null

function message(text, sticky = false) {
  clearTimeout(notice)
  $('status').textContent = text
  if (!sticky) notice = setTimeout(() => { $('status').textContent = '' }, 2600)
}

function error(text) {
  $('error').textContent = text
  $('error').hidden = !text
}

function toggle(ids) {
  const selected = new Set(history.current.selected)
  const clear = ids.every(id => selected.has(id))
  for (const id of ids) {
    if (clear) selected.delete(id)
    else selected.add(id)
  }
  select(selected)
}

function select(selected) {
  history.current = { ...history.current, selected }
  controls()
}

function choose(id, range) {
  const { pages } = history.current
  const start = pages.findIndex(p => p.id === anchor)
  const end = pages.findIndex(p => p.id === id)
  if (range && start !== -1) {
    const next = new Set(history.current.selected)
    for (const p of pages.slice(Math.min(start, end), Math.max(start, end) + 1)) next.add(p.id)
    select(next)
  } else {
    toggle([id])
    anchor = id
  }
}

function controls() {
  const { pages, selected } = history.current
  const n = selected.size
  const disabled = busy || !n
  $('add').disabled = $('open').disabled = $('sample').disabled = $('upload').disabled = busy
  $('reset').disabled = busy || !sources.size
  $('undo').disabled = busy || !history.past.length
  $('redo').disabled = busy || !history.future.length
  $('export').disabled = $('all').disabled = busy || !pages.length
  $('left').disabled = disabled || !pages.some((page, i) =>
    i && selected.has(page.id) && !selected.has(pages[i - 1].id))
  $('right').disabled = disabled || !pages.some((page, i) =>
    i < pages.length - 1 && selected.has(page.id) && !selected.has(pages[i + 1].id))
  $('rotate').disabled = $('remove').disabled = $('duplicate').disabled = disabled
  $('all').checked = Boolean(n && n === pages.length)
  $('all').indeterminate = n > 0 && n !== pages.length
  $('selection').textContent = n ? n + ' selected' : 'Select all'
  $('count').textContent = pages.length
  $('example').hidden = !sample
  $('sample').hidden = sample || pages.length > 0
  $('empty').hidden = pages.length > 0 || busy
  const selectedBySource = new Map()
  for (const [index, item] of Array.from($('pages').children).entries()) {
    const page = pages[index]
    const pressed = selected.has(page.id)
    item.querySelector('.sheet').setAttribute('aria-pressed', String(pressed))
    if (pressed) selectedBySource.set(page.source, (selectedBySource.get(page.source) ?? 0) + 1)
  }
  for (const item of $('sources').children) {
    const n = selectedBySource.get(+item.dataset.source)
    item.setAttribute('aria-pressed', n ? (n === +item.dataset.count ? 'true' : 'mixed') : 'false')
  }
}

function element(tag, cls, text) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text) node.textContent = text
  return node
}

function renderSources(pages) {
  $('sources').replaceChildren()
  const groups = Map.groupBy(pages, page => page.source)
  for (const [id, batch] of groups) {
    const { name, label, bytes } = sources.get(id)
    const size = bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB'
    const button = element('button', 'source')
    button.dataset.source = id
    button.dataset.count = batch.length
    button.title = 'Select pages from ' + name
    button.setAttribute('aria-description', 'Toggle all pages from this file')
    button.style.setProperty('--tag', label)
    const info = element('span', '', name)
    info.append(element('small', '', counts(batch.length) + ' · ' + size))
    button.append(icon('file'), info)
    button.onclick = () => toggle(batch.map(p => p.id))
    $('sources').append(button)
  }
}

function pageTile(page) {
  const tile = element('div', 'page')
  tile.dataset.id = page.id
  tile.dataset.angle = page.angle
  const source = sources.get(page.source)
  tile.style.setProperty('--tag', source.label)
  const sheet = element('button', 'sheet')
  const paper = element('span', 'paper')
  const tick = element('span', 'tick')
  tick.append(icon('check'))
  paper.append(tick, element('span', 'loading', '…'))
  sheet.append(paper)
  sheet.onclick = e => choose(page.id, e.shiftKey)
  sheet.draggable = true
  sheet.ondragstart = e => {
    if (busy) return e.preventDefault()
    if (!history.current.selected.has(page.id)) select(new Set([page.id]))
    dragging = history.current.selected
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(page.id))
    for (const el of $('pages').children) el.classList.toggle('dragging', dragging.has(+el.dataset.id))
  }
  sheet.ondragend = endDrag
  const caption = element('div', 'caption')
  const origin = source.name.replace(/\.pdf$/i, '') + ' · ' + (page.index + 1)
  const preview = element('button', 'preview')
  preview.append(icon('zoom'))
  preview.onclick = () => read(history.current.pages.findIndex(p => p.id === page.id))
  caption.append(element('b'), element('i'), element('span', '', origin), preview)
  caption.title = source.name + ', page ' + (page.index + 1)
  tile.append(sheet, caption)
  pictures.add(paper, page)
  return tile
}

function refresh() {
  const { pages } = history.current
  const used = history.usedSources()
  for (const [id, source] of sources) {
    if (!used.has(id)) {
      void source.preview.loadingTask.destroy()
      sources.delete(id)
    }
  }
  renderSources(pages)
  const existing = new Map(Array.from($('pages').children, node => [+node.dataset.id, node]))
  const tiles = pages.map((page, i) => {
    let tile = existing.get(page.id)
    if (tile && +tile.dataset.angle === page.angle) existing.delete(page.id)
    else tile = pageTile(page)
    const name = tile.querySelector('.caption').title
    tile.querySelector('b').textContent = i + 1
    tile.querySelector('.sheet').setAttribute('aria-label', 'Page ' + (i + 1) + ' from ' + name + ', rotated ' + page.angle + '°')
    const zoom = tile.querySelector('.preview')
    zoom.title = 'Preview page ' + (i + 1)
    zoom.setAttribute('aria-label', zoom.title)
    return tile
  })
  for (const el of existing.values()) pictures.remove(el.querySelector('.paper'))
  $('pages').replaceChildren(...tiles)
  controls()
}

function edit(action) {
  if (busy || $(action).disabled) return
  const focused = document.activeElement.closest('.page')?.dataset.id
  const { pages, selected } = history.current
  let next
  switch (action) {
    case 'undo': history.undo(); break
    case 'redo': history.redo(); break
    case 'left':
    case 'right':
      next = { pages: shift(pages, selected, action === 'left' ? -1 : 1), selected }
      break
    case 'rotate': next = { pages: rotate(pages, selected), selected }; break
    case 'remove':
      next = { pages: pages.filter(page => !selected.has(page.id)), selected: new Set() }
      message('Removed ' + counts(selected.size) + '. Undo to restore.')
      break
    case 'duplicate':
      if (pages.length + selected.size > MAX_PAGES) return message('A project supports up to 2,000 pages.')
      next = duplicate(pages, selected)
  }
  if (next) history.commit(next)
  refresh()
  if (focused) {
    const tile = Array.from($('pages').children).find(el => el.dataset.id === focused)
    if (tile) tile.querySelector('button').focus({ preventScroll: true })
    else $('undo').focus({ preventScroll: true })
  }
}

async function addFiles(files, example = false) {
  if (busy || !files.length) return
  busy = true
  controls()
  error('')
  message(example ? 'Opening sample project…' : 'Opening PDFs…', true)
  const replace = sample || example
  let total = replace ? 0 : [...sources.values()].reduce((n, s) => n + s.bytes, 0)
  const before = replace ? [] : history.current.pages
  const added = []
  const problems = []
  let nextLabel = replace ? 0 : sources.size
  for (const file of files) {
    const id = ++serial
    try {
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('Choose a PDF file.')
      if (total + file.size > MAX_BYTES) throw new Error('This exceeds 120 MB including undo history. Clear the project or add a smaller file.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const pdf = await readPDF(bytes)
      const count = pdf.getPageCount()
      if (count + before.length + added.length > MAX_PAGES) throw new Error('A project supports up to 2,000 pages.')
      const preview = await openPreview(bytes)
      if (preview.numPages !== count) {
        await preview.loadingTask.destroy()
        throw new Error('The PDF has inconsistent page counts. Save a new copy first.')
      }
      const label = labels[nextLabel++ % labels.length]
      sources.set(id, { pdf, preview, label, name: file.name, bytes: file.size })
      added.push(...slots(id, count))
      total += file.size
    } catch (err) {
      const reason = /password|encrypted/i.test(err.message) ? 'Unlock this PDF first.'
        : /^(Choose|This exceeds|A project|The PDF has)/.test(err.message) ? err.message
        : 'Could not open this PDF. Check the file or save a new copy.'
      problems.push(file.name + ' — ' + reason)
    }
  }
  if (added.length) {
    const frame = { pages: [...before, ...added], selected: new Set() }
    if (replace) history.replace(frame)
    else history.commit(frame)
    sample = example
    anchor = undefined
  }
  busy = false
  refresh()
  message(added.length && !example ? 'Added ' + counts(added.length) : '')
  if (problems.length) {
    error(problems.slice(0, 4).join(' ') + (problems.length > 4 ? ' More files could not be opened.' : ''))
    $('error').scrollIntoView({ block: 'center' })
  }
}

async function example() {
  busy = true
  controls()
  try {
    const { default: samples } = await import('./samples.js')
    const files = samples.map(({ name, data }) => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
      return new File([bytes], name, { type: 'application/pdf' })
    })
    busy = false
    await addFiles(files, true)
  } catch {
    busy = false
    message('')
    error('Could not load the sample. You can still choose your own PDFs.')
    refresh()
  }
}

for (const action of ['undo', 'redo', 'left', 'right', 'rotate', 'duplicate', 'remove']) {
  $(action).onclick = () => edit(action)
}
for (const action of ['add', 'upload', 'open']) $(action).onclick = () => $('files').click()
$('files').onchange = () => {
  addFiles([...$('files').files])
  $('files').value = ''
}
$('all').onchange = () => toggle(history.current.pages.map(page => page.id))
$('sample').onclick = example
$('help').onclick = () => $('guide').showModal()
$('reset').onclick = () => $('confirm').showModal()
$('clear').onclick = () => {
  $('confirm').close()
  sample = false
  history.replace({ pages: [], selected: new Set() })
  error('')
  message('')
  refresh()
}
for (const button of document.querySelectorAll('[data-close]')) {
  button.onclick = () => button.closest('dialog').close()
}

let pageIndex = 0
async function read(index) {
  const { pages } = history.current
  if (!pages[index]) return
  pageIndex = index
  const source = sources.get(pages[index].source)
  $('page-title').textContent = source.name + ' · ' + (pages[index].index + 1)
  $('position').textContent = (index + 1) + ' of ' + pages.length
  $('previous').disabled = index === 0
  $('next').disabled = index === pages.length - 1
  const target = element('div')
  target.append(element('span', 'loading', 'Loading…'))
  $('frame').replaceChildren(target)
  if (!$('reader').open) $('reader').showModal()
  try {
    await renderPage(source.preview, pages[index], target, 1800)
  } catch {
    target.textContent = 'No preview available for this page.'
  }
}
$('reader').onclose = () => $('frame').replaceChildren()
$('previous').onclick = () => read(pageIndex - 1)
$('next').onclick = () => read(pageIndex + 1)

$('export').onclick = () => {
  const { pages, selected } = history.current
  $('whole').textContent = 'All pages (' + pages.length + ')'
  $('partial').textContent = 'Selected pages (' + selected.size + ')'
  $('only').disabled = !selected.size
  $('output').elements.scope.value = 'all'
  $('numbers').value = ''
  setRange()
  $('save').showModal()
  $('name').select()
}

function clearRangeError() {
  $('range-error').textContent = ''
  $('numbers').removeAttribute('aria-invalid')
}

function setRange() {
  clearRangeError()
  $('range-fields').hidden = !$('range').checked
}

$('output').onchange = setRange
$('numbers').oninput = clearRangeError

$('output').onsubmit = async e => {
  e.preventDefault()
  if (busy) return
  const { pages, selected } = history.current
  let output = $('only').checked ? pages.filter(page => selected.has(page.id)) : pages
  if ($('range').checked) {
    try {
      output = pageRange(pages, $('numbers').value)
    } catch (err) {
      $('range-error').textContent = err.message
      $('numbers').setAttribute('aria-invalid', 'true')
      $('numbers').focus()
      return
    }
  }
  const name = filename($('name').value)
  busy = true
  controls()
  error('')
  $('save').close()
  message('Assembling ' + counts(output.length) + '…', true)
  try {
    const bytes = await assemble(output, sources)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
    link.download = name
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    message('Prepared ' + counts(output.length) + ' for download.')
  } catch {
    message('')
    error('Export failed. Try fewer pages, or reopen your PDFs in a new project.')
    $('error').scrollIntoView({ block: 'center' })
  } finally {
    busy = false
    controls()
  }
}

function resize() {
  const n = $('size').valueAsNumber
  const min = window.innerWidth < 626 ? [70, 95, 115, 172, 260][n]
    : [115, 150, 192, 255, 355][n]
  document.querySelector('main').style.setProperty('--min', min + 'px')
  $('smaller').disabled = n === 0
  $('larger').disabled = n === 4
}
$('size').oninput = resize
$('smaller').onclick = () => { $('size').stepDown(); resize() }
$('larger').onclick = () => { $('size').stepUp(); resize() }
window.addEventListener('resize', resize)

function endDrag() {
  dragging = null
  for (const tile of $('pages').children) tile.classList.remove('before', 'after', 'dragging')
}
function dragTarget(event) {
  const tile = event.target.closest('.page')
  if (!tile) return null
  const bounds = tile.getBoundingClientRect()
  const after = event.clientX > bounds.left + bounds.width / 2
  return { tile, after, boundary: Array.from($('pages').children).indexOf(tile) + Number(after) }
}

document.ondragover = e => {
  e.preventDefault()
  if (busy || document.querySelector('dialog[open]')) return
  if (dragging) {
    const target = dragTarget(e)
    for (const tile of document.querySelectorAll('.before,.after')) tile.classList.remove('before', 'after')
    if (target) target.tile.classList.add(target.after ? 'after' : 'before')
  } else if (e.dataTransfer.types.includes('Files')) $('dropzone').hidden = false
}
document.ondragleave = e => { if (!e.relatedTarget) $('dropzone').hidden = true }
document.ondrop = e => {
  e.preventDefault()
  $('dropzone').hidden = true
  if (busy || document.querySelector('dialog[open]')) return endDrag()
  if (dragging) {
    const target = dragTarget(e)
    if (target) {
      history.commit({ pages: insert(history.current.pages, dragging, target.boundary), selected: dragging })
      refresh()
    }
    endDrag()
  } else addFiles([...e.dataTransfer.files])
}

document.onkeydown = e => {
  if (busy) return
  if ($('reader').open) {
    if (e.key === 'ArrowRight') read(pageIndex + 1)
    if (e.key === 'ArrowLeft') read(pageIndex - 1)
    return
  }
  if (document.querySelector('dialog[open]') || e.target.matches('input:not([type="checkbox"])')) return
  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) {
    if (key === 'a') select(new Set(history.current.pages.map(p => p.id)))
    else if (key === 'z') edit(e.shiftKey ? 'redo' : 'undo')
    else if (key === 'y') edit('redo')
    else return
  } else if (e.altKey) {
    if (key === 'arrowleft') edit('left')
    else if (key === 'arrowright') edit('right')
    else return
  } else if (key === 'escape') select(new Set())
  else if (key === 'delete') edit('remove')
  else if (key === 'r') edit('rotate')
  else if (key === 'd') edit('duplicate')
  else return
  e.preventDefault()
}

resize()
example()
