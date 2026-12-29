import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const root = resolve('dist')
const types = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html',
  '.woff2': 'font/woff2', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.md': 'text/plain', '.txt': 'text/plain'
}

export function serve(port = 0) {
  const server = createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost')
      const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)))
      if (!path.startsWith(root + sep)) throw new Error('Invalid path')
      const data = await readFile(path)
      const mime = types[extname(path)] || 'application/octet-stream'
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

if (import.meta.main) {
  const server = await serve(Number(process.env.PORT || 4173))
  console.log('Leafbind is running at http://127.0.0.1:' + server.address().port + '/')
}
