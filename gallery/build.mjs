// Builds the parts gallery: one page, no server, that runs the base mod's own drawing code.
//   node gallery/build.mjs        writes gallery/index.html
// The mod's scene.ts is pure (no engine calls), so it goes into the page with its types stripped:
// what the gallery draws is what the mod draws. What a button DOES is acted out by page.js.
import { readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const read = name => readFileSync(join(here, name), 'utf8')
const source = readFileSync(join(here, '..', 'mods', 'pw-claude-mod-base', 'hooks', 'scene.ts'), 'utf8')
const names = [...source.matchAll(/^export (?:const|function) (\w+)/gm)].map(match => match[1])
// Wrapped, so the mod's short names (A, B, dot, look) do not meet the page's.
const scene = `const M = (() => {\n${stripTypeScriptTypes(source).replace(/^export /gm, '')}\nreturn { ${names.join(', ')} }\n})()`
const page = read('page.js')

// The self-check: the stripped module runs, and gives a scene, a grid and a picture.
const M = new Function(`${scene}; return M`)()
const made = M.look({ model: 'claude-x', effort: 'high', contextPct: 40, contextTokens: 90_000, costUsd: 1, cacheLeftMs: 60_000, cacheTtlMs: 300_000, recacheTokens: null, isBusy: false, isAuto: false, renewals: 0, fedAt: null }, 0)

if (made.phase !== 'warm' || M.cells(made, 0, 3).length === 0 || !M.drawScene(made).startsWith('<svg') || M.options('warm', false).length < 3) {
  throw new Error('The mod\'s scene module did not run as the gallery needs it to.')
}

for (const used of page.match(/\bM\.(\w+)/g) ?? []) {
  if (!names.includes(used.slice(2))) {
    throw new Error(`page.js uses ${used}, which scene.ts does not export.`)
  }
}

if (/<\/script/i.test(scene + page)) {
  throw new Error('A closing script tag inside the code would end the page early.')
}

writeFileSync(
  join(here, 'index.html'),
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mod parts gallery</title>
<style>${read('page.css')}</style>
<header>
  <h1>MOD PARTS</h1>
  <p>Every part of pw-claude-mod-base, drawn by the mod's own code. The session below is pretend: nothing here talks to Claude or costs anything.</p>
</header>
<section id="term" aria-label="A pretend session">
  <div id="log" aria-live="polite"></div>
  <div id="toast" role="status"></div>
  <div id="band"><pre id="dudes" class="raster" aria-hidden="true"></pre><div><div id="bandrows"></div><div id="buttons"></div><div id="hint" class="d"></div></div></div>
  <form id="prompt"><span>&#10095;</span><input id="say" autocomplete="off" aria-label="Type to the pretend session" placeholder="Type a message, or /pwbase now, /pwbase auto, /pwbase big, /pwbase hide, /wrapup"></form>
  <div id="status"><div id="own" class="d">cwd: repos\\my-project<br>&#9095; main<br>&#9205;&#9205; auto mode on</div><div id="mine"></div><pre id="pet" aria-hidden="true"></pre></div>
</section>
<nav id="knobs"><span id="knobset"></span><span id="clock" class="d"></span></nav>
<main id="parts"></main>
<script>
${scene}
${page}
</script>
</html>
`,
)
console.log(`gallery/index.html built from scene.ts (${names.length} exports)`)
