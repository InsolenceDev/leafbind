const paths = {
  undo: 'M9 5 3 11l6 6M4 11h10q7 0 7 8',
  redo: 'M15 5l6 6-6 6m5-6H10q-7 0-7 8',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  download: 'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  upload: 'M4 15v5h16v-5M12 15V3m-5 5 5-5 5 5',
  left: 'M11 5l-7 7 7 7M4 12h16',
  right: 'M13 5l7 7-7 7M20 12H4',
  rotate: 'M19 9a8 8 0 1 0 0 7M20 4v6h-6',
  reset: 'M5 9a8 8 0 1 1 0 7M4 4v6h6',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  trash: 'M4 6h16M9 5V3h6v2M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  code: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  lock: 'M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 5v1',
  question: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2.3q-2 1-2 2.5m0 3v.1',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  zoom: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6m-3-3v6',
  file: 'M5 2h9l5 5v15H5zM13 3v5h5m-9 5h6m-6 4h4',
  check: 'M4 12l5 5L20 6',
}

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}

document.querySelectorAll('[data-icon]').forEach(el => el.prepend(icon(el.dataset.icon)))
