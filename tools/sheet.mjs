// Draws a mod's scene in made-up states to one HTML page: the SVG the apps show, and the
// terminal's cell grid playing as it would above the prompt. No server: open the page.
//   node tools/sheet.mjs [out.html]        (default: sheet.html in the repo root, not committed)
// Node 24+ imports the mod's .ts file directly.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const out = process.argv[2] ?? join(root, 'sheet.html')
const { look, drawScene, describe, cells, rasterColumns, RASTER_ROWS, bar, contextWords, costWords, cacheWords, options } = await import(
  pathToFileURL(join(root, 'mods', 'pw-claude-mod-base', 'hooks', 'scene.ts')).href
)

const NOW = 1_800_000_000_000
const HOUR = 3_600_000
const facts = over => ({ model: 'claude-fable-5-2', effort: 'high', contextPct: 42, contextTokens: 312_000, costUsd: 1.23, cacheLeftMs: 42 * 60_000, cacheTtlMs: HOUR, recacheTokens: null, isBusy: false, isAuto: false, renewals: 0, fedAt: null, ...over })
const cases = {
  'just fed (a log flies in, they cheer)': facts({ cacheLeftMs: HOUR - 3000, fedAt: NOW - 3000 }),
  'warm, 42 min left of an hour': facts({}),
  'warm, auto feed on, 2 logs left, big conversation': facts({ cacheLeftMs: 30 * 60_000, isAuto: true, renewals: 1, contextTokens: 520_000, contextPct: 66, costUsd: 14.5 }),
  'cooling: 7 min left': facts({ cacheLeftMs: 7 * 60_000 }),
  'cooling, 5 minute cache: 45 s left': facts({ cacheLeftMs: 45_000, cacheTtlMs: 300_000, contextTokens: 61_000, contextPct: 8, effort: 'low' }),
  'cold for 12 min': facts({ cacheLeftMs: -12 * 60_000 }),
  'a turn is running, context nearly full': facts({ isBusy: true, contextPct: 91, effort: 'max' }),
  'nothing sent yet': facts({ cacheLeftMs: null, contextTokens: null, contextPct: null, costUsd: null, effort: null }),
}

// A Raster's cells back to coloured text, one <span> a cell.
function grid(encoded, cols) {
  const words = new Uint32Array(Uint8Array.from(Buffer.from(encoded, 'base64')).buffer)
  const paint = n => (n === 0x01000000 ? 'transparent' : `#${n.toString(16).padStart(6, '0')}`)
  let html = ''

  for (let i = 0; i < words.length / 3; i += 1) {
    html += `<span style="color:${paint(words[i * 3 + 1])};background:${paint(words[i * 3 + 2])}">${String.fromCodePoint(words[i * 3])}</span>${i % cols === cols - 1 ? '\n' : ''}`
  }

  return html
}

let html =
  '<!doctype html><meta charset="utf-8"><title>pw-claude-mod-base sheet</title><style>body{background:#1b1f24;color:#ccc;font:13px sans-serif;padding:12px}' +
  '.case{display:grid;grid-template-columns:370px 1fr;gap:14px;margin-bottom:18px;align-items:start}.term{background:#0c0c0c;padding:8px;border-radius:6px;display:flex;gap:16px;font:14px/1 Consolas,monospace}' +
  'pre{margin:0;font:14px/1 Consolas,monospace}.rows{line-height:1.05}.b{border:1px solid #666;padding:0 5px;margin-right:6px}.small{font-size:11px;color:#888}</style>'
const frames = {}

for (const [name, one] of Object.entries(cases)) {
  const scene = look(one, NOW)
  const svg = drawScene(scene)

  for (const hole of ['undefined', 'NaN', 'null']) {
    if (svg.includes(hole)) throw new Error(`${name}: the svg holds "${hole}"`)
  }

  const id = `t${Object.keys(frames).length}`
  const tone = { none: '#ccc', working: '#ccc', warm: '#3ddc84', cooling: '#ffb000', cold: '#ff5d5d' }[scene.phase]

  frames[id] = Array.from({ length: 28 }, (_, t) => grid(cells(scene, t, 3), rasterColumns(3)))
  frames[`${id}n`] = Array.from({ length: 28 }, (_, t) => grid(cells(scene, t, 1), rasterColumns(1)))
  html +=
    `<div><b>${name}</b></div><div class="case"><img width="360" src="data:image/svg+xml;utf8,${encodeURIComponent(svg)}"><div>` +
    `<div class="term"><pre id="${id}"></pre><div class="rows"><div>${scene.model} · thinking ${scene.effort} · <i style="color:#888">“${scene.quip}”</i></div>` +
    `<div>context ${bar(scene.contextPct, 10)} ${contextWords(scene)} · cost ${costWords(scene)} · <span style="color:${tone}">cache ${cacheWords(scene)}</span></div>` +
    `<div style="margin-top:3px">${options(scene.phase, scene.isAuto).map(o => `<span class="b">${o.label}</span>`).join('')}</div></div></div>` +
    `<div class="term" style="margin-top:6px;width:max-content"><pre id="${id}n"></pre><span class="small">narrow terminal: one Claude</span></div>` +
    `<div class="small" style="margin-top:6px">${describe(scene)}</div></div></div>`
}

html += `<script>const F=${JSON.stringify(frames)};let t=0;const paint=()=>{for(const id in F)document.getElementById(id).innerHTML=F[id][t%28];t++};paint();setInterval(paint,350)</script>`
writeFileSync(out, html)
console.log('drawn', Object.keys(cases).length, 'states to', out)
