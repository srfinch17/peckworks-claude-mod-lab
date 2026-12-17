// Checks the palette engine, writes each starter mood as a Claude Code theme, and builds the page.
//   node theme-lab/build.mjs              check, write themes into ~/.claude/themes, build index.html
//   node theme-lab/build.mjs --no-install check and build the page only
//   node theme-lab/build.mjs --add '<recipe json>'   also save one recipe copied from the page
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { contrast, derive, GROUPS, hexToOklch, oklch, TOKENS } from './derive.mjs'
import { RECIPES } from './recipes.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const added = args.includes('--add') ? [JSON.parse(args[args.indexOf('--add') + 1])] : []
const BG = '#0c0c0c'
// Hues round the wheel: how far apart two are, in degrees.
const apart = (a, b) => Math.abs(((hexToOklch(a).H - hexToOklch(b).H + 540) % 360) - 180)

// ---------------------------------------------------------------- the check: every mood, every promise

// The maths goes there and back: a colour read and written again is the same colour.
for (const hex of ['#d97757', '#2ec4b6', '#ffffff', '#000000', '#ff4fd8']) {
  const { L, C, H } = hexToOklch(hex)

  assert.equal(oklch(L, C, H), hex, `round trip ${hex}`)
}

assert.equal(new Set(TOKENS).size, TOKENS.length, 'a token sits in two groups')

for (const recipe of [...RECIPES, ...added]) {
  const { overrides: o } = derive(recipe)
  const say = what => `${recipe.name}: ${what}`

  assert.deepEqual(Object.keys(o).sort(), [...TOKENS].sort(), say('every token, and no other'))

  for (const [token, color] of Object.entries(o)) {
    assert.match(color, /^#[0-9a-f]{6}$/, say(`${token} is ${color}`))
  }

  // Readable: plain and quiet text on the terminal, text on every background a theme paints, badge text on its badge.
  assert.ok(contrast(o.text, BG) >= 10, say('text on the terminal'))
  assert.ok(contrast(o.inactive, BG) >= 4.5, say('quiet text on the terminal'))

  for (const back of ['diffAdded', 'diffRemoved', 'diffAddedWord', 'diffRemovedWord', 'userMessageBackground', 'userMessageBackgroundHover', 'bashMessageBackgroundColor', 'memoryBackgroundColor', 'selectionBg', 'composerSidebarBackground']) {
    assert.ok(contrast(o.text, o[back]) >= 4.5, say(`text on ${back}: ${contrast(o.text, o[back]).toFixed(1)}`))
  }

  for (const front of ['claude', 'success', 'error', 'warning', 'permission', 'planMode', 'autoAccept', 'bashBorder', 'suggestion', 'remember', 'merged', 'ide', 'fastMode', 'effortUltra']) {
    assert.ok(contrast(o[front], BG) >= 4.5, say(`${front} on the terminal: ${contrast(o[front], BG).toFixed(1)}`))
    assert.ok(contrast(o.inverseText, o[front]) >= 4.5, say(`badge text on ${front}`))
  }

  // Meaning survives the mood: good, bad and careful never drift into each other, in any theme.
  assert.ok(apart(o.success, o.error) >= 80, say('good and bad are far apart'))
  assert.ok(apart(o.warning, o.error) >= 35, say('careful and bad are apart'))
  assert.ok(apart(o.warning, o.success) >= 35, say('careful and good are apart'))
  // A meter must show its fill.
  assert.ok(contrast(o.rate_limit_fill, o.rate_limit_empty) >= 3, say('the meter shows its fill'))
}

console.log(`checked ${RECIPES.length + added.length} moods, ${TOKENS.length} colours each`)

// ---------------------------------------------------------------- the themes

if (!args.includes('--no-install')) {
  const folder = join(homedir(), '.claude', 'themes')

  mkdirSync(folder, { recursive: true })

  for (const recipe of [...RECIPES, ...added]) {
    // The recipe rides along: Claude Code ignores keys it does not know, and the mood is not lost.
    writeFileSync(join(folder, `pw-${recipe.slug}.json`), `${JSON.stringify({ ...derive(recipe), recipe }, null, 2)}\n`)
  }

  console.log(`wrote ${RECIPES.length + added.length} themes to ${folder}`)
}

// ---------------------------------------------------------------- the page

const read = name => readFileSync(join(here, name), 'utf8')
const engine = read('derive.mjs').replace(/^export /gm, '')
const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3' fill='%230c0c0c'/%3E%3Crect x='2' y='3' width='4' height='10' fill='%23d97757'/%3E%3Crect x='6' y='3' width='4' height='10' fill='%2362df78'/%3E%3Crect x='10' y='3' width='4' height='10' fill='%236f9bff'/%3E%3C/svg%3E"

writeFileSync(
  join(here, 'index.html'),
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Theme lab</title>
<link rel="icon" href="${icon}">
<style>${read('page.css')}</style></head>
<body>
<header><h1>THEME LAB</h1><p>One colour or one mood in, a whole Claude Code theme out. Colour follows meaning: hover a colour at the right to see where it is used.</p></header>
<main>
<aside><h2>Moods</h2><div id="cards"></div></aside>
<section>
<div id="stage">${read('sample-terminal.html')}</div>
</section>
<aside>
<div class="panel"><h2>This mood</h2>
<label class="row">name<input id="name" type="text"></label>
<label class="row">mood<input id="words" type="text"></label>
<label class="row">Claude<input id="accent" type="color"><span></span></label>
<label class="row">you<input id="second" type="color"><span><input id="auto" type="checkbox"> auto</span></label>
<label class="row">vivid<input id="vivid" type="range" min="0" max="1" step="0.05"><output id="vividOut"></output></label>
<label class="row">contrast<input id="contrast" type="range" min="0" max="1" step="0.05"><output id="contrastOut"></output></label>
<label class="row">terminal<input id="bg" type="color" value="${BG}"><span></span></label>
<p id="read"></p>
<div class="out"><button data-copy="recipe">Copy recipe</button><button id="save">Save theme file</button><button data-copy="json">Copy theme</button></div>
<textarea id="recipe" readonly></textarea><textarea id="json" readonly></textarea>
</div>
<div class="panel"><h2>Colour by meaning</h2><div id="legend"></div></div>
</aside>
</main>
<script>
${engine}
const RECIPES = ${JSON.stringify(RECIPES)}
${read('page.js')}
</script>
</body></html>
`,
)
console.log(`built ${join(here, 'index.html')}`)
