import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'

// Two small field guides, drawn as native PDF vectors and selectable text.
const colors = {
  ink: '0c4237', paper: 'fffdf5', sage: 'c2e7c6', jade: '2d886c',
  citron: 'edf39b', lilac: 'd6ccff', sky: '94ccea', pollen: 'ffc253',
  coral: 'f67156', pink: 'ffd8d3', plum: '491c38', rose: 'c5344d'
}
const color = key => rgb(...colors[key].match(/../g).map(part => parseInt(part, 16) / 255))

function sheet(doc, fonts, background) {
  const page = doc.addPage([480, 600])
  const rect = (x, y, width, height, fill) =>
    page.drawRectangle({ x, y: 600 - y - height, width, height, color: color(fill) })
  const disc = (x, y, size, fill) =>
    page.drawCircle({ x, y: 600 - y, size, color: color(fill) })
  const word = (text, x, y, size, fill, face = 'sans') =>
    page.drawText(text, { x, y: 600 - y, size, color: color(fill), font: fonts[face] })
  const shape = (path, x, y, scale, angle, fill) =>
    page.drawSvgPath(path, { x, y: 600 - y, scale, rotate: degrees(angle), color: color(fill) })
  const leaf = (x, y, size, angle, fill, vein) => {
    shape('M0 0 C-92 -69 -16 -162 0 -200 C10 -143 84 -80 0 0Z', x, y, size, angle, fill)
    shape('M0 2 Q-16 -91 0 -175 Q-9 -105 5 -1Z', x, y, size, angle, vein)
  }
  const daisy = (x, y, size, petal, center) => {
    for (let i = 0; i < 9; i++) {
      shape('M0 0 C-83 -104 -20 -130 0 -116 C51 -136 52 -59 0 0Z',
        x, y, size, 40 * i, petal)
    }
    disc(x, y, size * 31, center)
    for (let i = 0; i < 6; i++) {
      disc(x + size * 16 * Math.sin(i * Math.PI / 3),
        y + size * 16 * Math.cos(i * Math.PI / 3), 3 * size, petal)
    }
  }
  const frond = (x, y, size, angle, fill) => {
    const theta = angle * Math.PI / 180
    shape('M-5 0 L0 -355 L6 0Z', x, y, size, angle, fill)
    for (let i = 0; i < 9; i++) {
      for (const direction of [1, -1]) {
        const d = (32 * i + 30 + direction * 4) * size
        shape('M0 0 Q-29 -60 0 -116 Q26 -26 0 0Z',
          x - d * Math.sin(theta), y - d * Math.cos(theta),
          size * (1 - i / 15), angle + direction * (65 - i * 4), fill)
      }
    }
  }
  const paragraph = (text, y, fill) => {
    const words = text.split(' ')
    let line = ''
    for (const token of words) {
      if (fonts.sans.widthOfTextAtSize(line + token, 17) > 398) {
        word(line, 40, y, 17, fill)
        y += 23
        line = ''
      }
      line += token + ' '
    }
    word(line, 40, y, 17, fill)
  }
  rect(0, 0, 480, 600, background)
  return { rect, disc, word, leaf, daisy, frond, paragraph }
}

function cover(doc, fonts, flower) {
  const { word, rect, leaf, daisy, frond, disc } = sheet(doc, fonts, flower ? 'pink' : 'ink')
  const fill = flower ? 'plum' : 'citron'
  word('Pocket field guides', 34, 45, 16, fill, 'bold')
  word(flower ? 'Vol. 02' : 'Vol. 01', 393, 45, 16, fill)
  rect(35, 60, 410, 1, fill)
  word(flower ? 'In bloom' : 'Foliage', 29, 164, 107, fill, 'serif')
  if (flower) {
    leaf(169, 615, 1.45, 4, 'ink', 'citron')
    leaf(173, 620, 1.22, -65, 'ink', 'citron')
    daisy(395, 506, 1.38, 'pollen', 'plum')
    daisy(140, 349, 1.32, 'rose', 'pollen')
    daisy(406, 253, .56, 'paper', 'plum')
  } else {
    disc(353, 316, 100, 'pollen')
    leaf(149, 635, 2.1, 10, 'sage', 'ink')
    leaf(263, 620, 1.87, -45, 'jade', 'citron')
    frond(223, 665, 1.35, -8, 'citron')
    frond(475, 650, .80, 32, 'sage')
    leaf(80, 630, 1.36, 24, 'jade', 'ink')
  }
}

const leaves = [
  ['Fern fronds', 'Look under a mature frond. The small clusters on the underside are often spore cases. Note how they follow the veins.', 'sage', 'frond'],
  ['Leaf shapes', 'Trace the edge of a leaf with your eye. Compare the length of the blade to its width, then sketch its outline.', 'citron', 'blade'],
  ['A canopy', 'Stand below a tree and look up. Where do the branches meet? Draw the gaps between them to find the shape of the crown.', 'sky', 'tree']
]
const flowers = [
  ['Petal count', 'Follow the rim of a single flower head. A daisy holds many small flowers together in what looks like a single bloom.', 'lilac', 'daisy'],
  ['Pollinators', 'Watch a patch of flowers for ten minutes. Tally the visits from bees, beetles and other insects without disturbing them.', 'pollen', 'cluster'],
  ['Seed heads', 'Return after the petals drop. Compare the shapes left behind and look for signs of how seeds travel by wind or water.', 'pink', 'seed']
]

function plate(doc, fonts, flower, index) {
  const [title, body, backdrop, kind] = (flower ? flowers : leaves)[index]
  const { word, rect, leaf, daisy, frond, disc, paragraph } = sheet(doc, fonts, 'paper')
  const fill = flower ? 'plum' : 'ink'
  word(flower ? 'In bloom' : 'Foliage', 40, 44, 16, fill, 'bold')
  word('0' + (index + 2), 419, 44, 16, fill)
  rect(40, 60, 400, 1, fill)
  const y = index === 1 ? 114 : 0
  rect(40, 84 + y, 400, 250, backdrop)
  word(title, 37, index === 1 ? 145 : 410, 63, fill, 'serif')
  paragraph(body, index === 1 ? 485 : 458, fill)
  if (kind === 'frond') {
    frond(170, 322, .69, -35, 'ink')
    frond(155, 323, .53, 24, 'jade')
    frond(201, 323, .55, -61, 'jade')
  } else if (kind === 'blade') {
    leaf(120, 419, .92, -8, 'jade', 'citron')
    leaf(255, 430, 1.07, 10, 'ink', 'citron')
    leaf(324, 407, .80, -18, 'jade', 'citron')
  } else if (kind === 'tree') {
    disc(302, 170, 59, 'pollen')
    for (let i = 0; i < 7; i++) {
      leaf(240, 333, 1.12 - .058 * Math.abs(3 - i), (i - 3) * 21, i % 2 ? 'jade' : 'ink', 'citron')
    }
  } else if (kind === 'daisy') {
    daisy(236, 209, .96, 'paper', 'rose')
  } else if (kind === 'cluster') {
    daisy(143, 319, .79, 'rose', 'pollen')
    daisy(250, 362, .66, 'paper', 'plum')
    daisy(348, 286, .58, 'coral', 'plum')
  } else {
    for (const [x, top] of [[130, 197], [240, 159], [346, 211]]) {
      rect(x - 2, top, 4, 333 - top, 'ink')
      for (let i = 0; i < 32; i++) {
        const r = Math.sqrt(i) * 10
        disc(x + Math.cos(i * 2.4) * r, top + Math.sin(i * 2.4) * r, 6, i % 3 ? 'plum' : 'rose')
      }
    }
  }
}

export async function makeSamples() {
  const samples = []
  for (const flower of [false, true]) {
    const doc = await PDFDocument.create({ updateMetadata: false })
    doc.setTitle(flower ? 'In bloom' : 'Foliage')
    const fonts = {
      sans: await doc.embedFont(StandardFonts.Helvetica),
      bold: await doc.embedFont(StandardFonts.HelveticaBold),
      serif: await doc.embedFont(StandardFonts.TimesRoman)
    }
    cover(doc, fonts, flower)
    for (let i = 0; i < 3; i++) plate(doc, fonts, flower, i)
    samples.push({ name: doc.getTitle() + '.pdf', data: Buffer.from(await doc.save()).toString('base64') })
  }
  return samples
}
