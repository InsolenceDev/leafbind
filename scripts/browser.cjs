const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs/promises')
const { chromium } = require('playwright-core')
const { AxeBuilder } = require('@axe-core/playwright')
const { PDFDocument, degrees } = require('pdf-lib')

async function fixture(name, labels, turn = 0) {
  const pdf = await PDFDocument.create()
  for (const label of labels) {
    const page = pdf.addPage([320, 420])
    page.drawText(label, { x: 42, y: 285, size: 18 })
    page.setRotation(degrees(turn))
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
}

async function download(page, expected) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')])
  assert.equal(file.suggestedFilename(), 'Garden.pdf')
  const bytes = await fs.readFile(await file.path())
  if (process.env.PDF_TEST_OUTPUT && expected.length === 4) {
    await fs.writeFile(process.env.PDF_TEST_OUTPUT, bytes)
  }
  // Read the downloaded PDF with PDF.js, independently of the pdf-lib writer.
  const pages = await page.evaluate(async data => {
    const { openPreview } = await import('./preview.js')
    const doc = await openPreview(Uint8Array.from(atob(data), c => c.charCodeAt(0)))
    const results = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const text = await page.getTextContent()
      results.push([text.items.map(item => item.str).join(''), page.rotate])
    }
    await doc.loadingTask.destroy()
    return results
  }, bytes.toString('base64'))
  assert.deepEqual(pages, expected)
  console.log('Verified downloaded text and rotation', pages)
}

async function checkLayout(page) {
  await page.waitForFunction(() => document.querySelectorAll('#pages canvas').length === 8)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.sheet').nth(1).click()
  await page.locator('.sheet').nth(5).click()
  await page.mouse.move(0, 0)
  if (process.argv.includes('--preview')) {
    await fs.mkdir('docs', { recursive: true })
    await page.screenshot({ path: path.resolve('docs', 'preview.png'), fullPage: true })
  }
  for (const width of [1366, 1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 980 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    if (width === 390 && process.argv.includes('--preview')) {
      await page.screenshot({ path: path.resolve('docs', 'mobile.png'), fullPage: true })
    }
    if ([1366, 390].includes(width)) {
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      assert.deepEqual(result.violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]), [])
    }
  }
  console.log('Six layout widths and two axe scans passed')
  await page.setViewportSize({ width: 1366, height: 980 })
}

async function edit(page) {
  const sheet = i => page.locator('.sheet').nth(i)
  const click = selector => page.locator(selector).click()
  const text = selector => page.locator(selector).textContent()
  const ready = n => page.waitForFunction(n => document.querySelectorAll('#pages canvas').length === n &&
    document.querySelector('#count').textContent === String(n) && !document.querySelector('#add').disabled, n)

  await page.setInputFiles('#files', [
    await fixture('Leaves.pdf', ['Fern', 'Birch']),
    await fixture('Flowers.pdf', ['Rose'], 90),
    { name: 'Damaged.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') }
  ])
  await ready(3)
  assert.match(await text('#error'), /Damaged.pdf/)
  assert.equal(await page.locator('.source').count(), 2)
  await click('.source:first-child')
  assert.equal(await text('#selection'), '2 selected')
  await page.keyboard.press('Escape')
  await sheet(2).dragTo(sheet(0), { targetPosition: { x: 8, y: 20 } })
  assert.match(await sheet(0).getAttribute('aria-label'), /Flowers.pdf/)
  await click('#right')
  await click('#rotate')
  await click('#duplicate')
  await ready(4)
  await page.keyboard.press('r')
  await page.keyboard.press('Delete')
  await ready(3)
  await click('#undo')
  await ready(4)
  await click('#redo')
  await ready(3)
  await page.keyboard.press('Control+z')
  await ready(4)
  await page.locator('.preview').first().click()
  await page.locator('#frame canvas').waitFor()
  await page.keyboard.press('ArrowRight')
  assert.equal(await text('#position'), '2 of 4')
  await page.keyboard.press('Escape')

  await click('#export')
  await page.fill('#name', 'Garden.pdf.pdf')
  const all = [['Fern', 0], ['Rose', 180], ['Rose', 270], ['Birch', 0]]
  await download(page, all)
  await click('#export')
  await click('#only')
  await download(page, [all[2]])
  await click('#export')
  await click('#range')
  await page.fill('#numbers', '3-2')
  await click('#download')
  assert.match(await text('#range-error'), /smaller/)
  await page.fill('#numbers', '4, 2, 1–2')
  await download(page, [all[0], all[1], all[3]])
  await click('#reset')
  await click('#clear')
  assert.equal(await page.locator('#empty').isVisible(), true)
  assert.equal(await page.isDisabled('#undo'), true)
}

async function main() {
  const { serve } = await import('./serve.js')
  const server = process.env.BASE_URL ? null : await serve()
  const url = process.env.BASE_URL || 'http://127.0.0.1:' + server.address().port + '/'
  let browser
  try {
    const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
    browser = await chromium.launch({ channel })
    const context = await browser.newContext({ viewport: { width: 1366, height: 980 }, deviceScaleFactor: 1.5 })
    const page = await context.newPage()
    const issues = []
    page.on('pageerror', e => issues.push(e.message))
    page.on('response', r => { if (r.status() >= 400) issues.push([r.url(), r.status()]) })
    page.on('request', r => {
      if (r.url().startsWith('http') && (new URL(r.url()).origin !== new URL(url).origin || r.method() !== 'GET')) {
        issues.push([r.method(), r.url()])
      }
    })
    assert.equal((await page.goto(url)).status(), 200)
    await checkLayout(page)
    await edit(page)
    assert.deepEqual(issues, [])
    console.log('Passed', url)
  } finally {
    await browser?.close()
    server?.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
