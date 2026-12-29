import { getDocument, GlobalWorkerOptions } from './vendor/pdf.mjs'

const vendor = file => new URL('./vendor/' + file, import.meta.url).href
GlobalWorkerOptions.workerSrc = vendor('pdf.worker.mjs')
GlobalWorkerOptions.rendererSrc = vendor('pdf.renderer.mjs')

export async function openPreview(bytes) {
  // PDF.js transfers ownership of the buffer to a worker. Preserve pdf-lib's copy.
  const task = getDocument({
    data: bytes.slice(),
    cMapUrl: vendor('cmaps/'),
    standardFontDataUrl: vendor('standard_fonts/'),
    wasmUrl: vendor('wasm/'),
    iccUrl: vendor('iccs/')
  })
  task.onPassword = () => task.destroy()
  try {
    return await task.promise
  } catch (error) {
    await task.destroy()
    throw error
  }
}

export async function renderPage(doc, page, container, limit, thumb = false) {
  const original = await doc.getPage(page.index + 1)
  if (!container.isConnected) return
  const rotation = (original.rotate + page.angle) % 360
  const size = original.getViewport({ scale: 1, rotation })
  if (!size.width || !size.height) throw new Error('Invalid page bounds')
  const viewport = original.getViewport({ scale: limit / Math.max(size.width, size.height), rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const task = original.render({ canvas, viewport })
  await task.promise
  if (!container.isConnected) return
  if (thumb) {
    const ratio = size.width / size.height
    container.style.width = Math.min(100, 125 * ratio) + '%'
    container.style.height = Math.min(100, 80 / ratio) + '%'
  }
  container.querySelector('.loading')?.remove()
  container.append(canvas)
}

// Render only pages near the viewport. Discard their bitmaps when they move
// well outside that window, keeping the backing PDF documents for re-rendering.
export function thumbnails(sources) {
  const queued = new Set()
  let active = 0
  const tasks = new WeakMap()

  function next() {
    if (active >= 3 || !queued.size) return
    const [el] = queued
    queued.delete(el)
    const task = tasks.get(el)
    if (!task || !el.isConnected) return next()
    task.busy = true
    active++
    const source = sources.get(task.page.source)
    renderPage(source.preview, task.page, el, 640, true)
      .catch(() => {
        const status = el.querySelector('.loading') ?? document.createElement('span')
        status.className = 'loading'
        status.textContent = 'No preview'
        el.append(status)
        task.failed = true
      })
      .finally(() => {
        task.busy = false
        active--
        if (!task.visible) el.querySelector('canvas')?.remove()
        next()
      })
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const task = tasks.get(target)
      if (!task) continue
      task.visible = isIntersecting
      if (isIntersecting && !task.busy && !task.failed && !target.querySelector('canvas')) {
        queued.add(target)
        next()
      } else if (!isIntersecting) {
        queued.delete(target)
        target.querySelector('canvas')?.remove()
      }
    }
  }, { rootMargin: '500px 0px' })

  return {
    add(el, page) {
      tasks.set(el, { page })
      observer.observe(el)
    },
    remove(el) {
      observer.unobserve(el)
      tasks.delete(el)
      queued.delete(el)
    }
  }
}
