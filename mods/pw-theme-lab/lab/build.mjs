// Checks the palette engine, writes each starter mood as a Claude Code theme, and builds the page.
//   node build.mjs                  check, write the starter themes into this plugin's themes/, build index.html
//   node build.mjs --live           the same, and also write them into ~/.claude/themes: a running session
//                                   reloads those as they change, an installed plugin's copies only on an update
//   node build.mjs --add <recipe>   check one recipe (a file holding its JSON, or the JSON itself), write it
//                                   into ~/.claude/themes, and stop: what the plugin's skill runs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { BG, derive, hexToOklch, oklch, problems, TOKENS } from './derive.mjs'
import { RECIPES } from './recipes.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const live = join(homedir(), '.claude', 'themes')

// One recipe to one theme file. A recipe that breaks a promise is refused, with the lines that say which.
function write(folder, recipe) {
  const theme = derive(recipe)

  assert.deepEqual(Object.keys(theme.overrides).sort(), [...TOKENS].sort(), `${recipe.name}: every token, and no other`)

  for (const [token, color] of Object.entries(theme.overrides)) {
    assert.match(color, /^#[0-9a-f]{6}$/, `${recipe.name}: ${token} is ${color}`)
  }

  assert.deepEqual(problems(theme), [], recipe.name)
  // A slug typed by hand may hold anything, and the page hands over one that already starts "pw-".
  const slug = String(recipe.slug ?? recipe.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^pw-/, '')
  const file = join(folder, `pw-${slug}.json`)

  mkdirSync(folder, { recursive: true })
  // The recipe rides along: Claude Code ignores keys it does not know, and the mood is not lost.
  writeFileSync(file, `${JSON.stringify({ ...theme, recipe }, null, 2)}\n`)

  return file
}

if (args.includes('--add')) {
  const given = args[args.indexOf('--add') + 1] ?? ''
  const recipe = JSON.parse(existsSync(given) ? readFileSync(given, 'utf8') : given)

  assert.match(String(recipe.accent), /^#([0-9a-f]{3}|[0-9a-f]{6})$/i, 'a recipe needs an accent colour, as #rrggbb')
  console.log(`wrote ${write(live, { name: 'PW Theme', ...recipe })}: pick "${recipe.name ?? 'PW Theme'}" in /theme`)
  process.exit(0)
}
// ---------------------------------------------------------------- the check: every mood, every promise

// The maths goes there and back: a colour read and written again is the same colour.
for (const hex of ['#d97757', '#2ec4b6', '#ffffff', '#000000', '#ff4fd8']) {
  const { L, C, H } = hexToOklch(hex)

  assert.equal(oklch(L, C, H), hex, `round trip ${hex}`)
}

assert.equal(new Set(TOKENS).size, TOKENS.length, 'a token sits in two groups')

// The page's sliders and its Random button reach any recipe, not only the moods above: so does this.
// Every hue, dark to light and grey to neon accents, each slider end to end, the second colour worked out or given.
let swept = 0

for (let hue = 0; hue < 360; hue += 15) {
  for (const light of [0.5, 0.72, 0.9]) {
    for (const strong of [0.01, 0.1, 0.25]) {
      for (const vivid of [0, 0.25, 0.5, 0.75, 1]) {
        for (const crisp of [0, 0.5, 0.75, 1]) {
          for (const second of [undefined, 60, 180]) {
            const recipe = { accent: oklch(light, strong, hue), second: second === undefined ? undefined : oklch(0.75, 0.15, (hue + second) % 360), vivid, contrast: crisp }

            assert.deepEqual(problems(derive(recipe)), [], JSON.stringify(recipe))
            swept += 1
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------- the themes

for (const folder of [join(here, '..', 'themes'), ...(args.includes('--live') ? [live] : [])]) {
  for (const recipe of RECIPES) {
    write(folder, recipe)
  }

  console.log(`wrote ${RECIPES.length} themes to ${folder}`)
}

console.log(`checked ${RECIPES.length} moods and ${swept} swept recipes, ${TOKENS.length} colours each, on a ${BG} terminal`)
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
<aside><h2>Moods</h2><button id="roll" class="card" title="Any colours, rolled up to 50 times for one that passes every check on the terminal colour picked at the right"><b>&#9856; Random</b><span>roll a mood nobody picked</span></button><div id="cards"></div></aside>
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
