// A slot represents a page in the output, including duplicate uses of a source page.
let serial = 0

export function slots(source, count) {
  return Array.from({ length: count }, (_, index) => ({
    id: ++serial, source, index, angle: 0
  }))
}

export function rotate(pages, selected) {
  return pages.map(page => selected.has(page.id)
    ? { ...page, angle: (page.angle + 90) % 360 } : page)
}

export function duplicate(pages, selected) {
  const copies = pages.filter(page => selected.has(page.id))
    .map(page => ({ ...page, id: ++serial }))
  const after = pages.findLastIndex(page => selected.has(page.id)) + 1
  return {
    pages: pages.toSpliced(after, 0, ...copies),
    selected: new Set(copies.map(page => page.id))
  }
}

// Move all selected runs by one position, even in a noncontiguous selection.
export function shift(pages, selected, direction) {
  const result = [...pages]
  const start = direction === -1 ? 1 : result.length - 2
  for (let i = start; i >= 0 && i < result.length; i -= direction) {
    const next = i + direction
    if (selected.has(result[i].id) && !selected.has(result[next].id)) {
      const moved = result[i]
      result[i] = result[next]
      result[next] = moved
    }
  }
  return result
}

export function insert(pages, selected, boundary) {
  const position = pages.slice(0, boundary).filter(page => !selected.has(page.id)).length
  const moving = pages.filter(page => selected.has(page.id))
  return pages.filter(page => !selected.has(page.id)).toSpliced(position, 0, ...moving)
}

// Resolve one-based output positions after arranging and duplicating pages.
// Merge overlapping intervals so even a long list visits each page only once.
export function pageRange(pages, value) {
  const ranges = value.split(',').map(part => {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    if (!match) throw new Error('Enter page numbers or ranges separated by commas.')
    const first = Number(match[1])
    const last = Number(match[2] ?? match[1])
    if (first < 1 || last < 1 || first > pages.length || last > pages.length) {
      throw new Error('Choose page numbers between 1 and ' + pages.length + '.')
    }
    if (last < first) throw new Error('Start each range with the smaller number.')
    return [first, last]
  })
  ranges.sort((a, b) => a[0] - b[0])
  const output = []
  let end = 0
  for (const [first, last] of ranges) {
    for (let i = Math.max(first - 1, end); i < last; i++) output.push(pages[i])
    end = Math.max(end, last)
  }
  return output
}

export function filename(value) {
  const clean = value.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/(?:\.pdf)+$/i, '').replace(/^\.+|[. ]+$/g, '').trim()
  return (clean.slice(0, 128) || 'Leafbind') + '.pdf'
}

export class History {
  past = []
  future = []
  current = { pages: [], selected: new Set() }

  replace(next) {
    this.past = []
    this.future = []
    this.current = next
  }

  commit(next) {
    if (next.pages.length === this.current.pages.length &&
        next.pages.every((page, i) => page === this.current.pages[i])) return
    this.past.push(this.current)
    if (this.past.length > 50) this.past.shift()
    this.future = []
    this.current = next
  }

  undo() {
    if (!this.past.length) return
    this.future.push(this.current)
    this.current = this.past.pop()
  }

  redo() {
    if (!this.future.length) return
    this.past.push(this.current)
    this.current = this.future.pop()
  }

  usedSources() {
    const ids = new Set()
    for (const frame of [...this.past, this.current, ...this.future]) {
      for (const page of frame.pages) ids.add(page.source)
    }
    return ids
  }
}
