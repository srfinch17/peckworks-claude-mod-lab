// Copies the lab's mods into the folder a Claude Code session hot-loads mods from, so the
// session shows the repo's current code when its turn ends.
//   node tools/try.mjs <session mods folder> [mod-name ...]
// The folder is the one the plugin-authoring skill names under WHERE TO WRITE IT
// (~/.claude/dev-mods/<session id>). The repo stays the one place a mod is edited.
import { cpSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const [, , target, ...named] = process.argv

if (target === undefined) {
  console.error('usage: node tools/try.mjs <session mods folder> [mod-name ...]')
  process.exit(1)
}

for (const mod of named.length > 0 ? named : readdirSync(join(root, 'mods'))) {
  // shortcut: a file deleted or renamed in the repo stays in the copy, clear the session's copy by hand when that matters.
  // The engine's own types folder and tsconfig belong to the copy it loaded, not to the repo.
  cpSync(join(root, 'mods', mod), join(target, mod), { recursive: true, filter: from => !/[\\/]\.claude-plugin[\\/]types|tsconfig\.json$/.test(from) })
  console.log('copied', mod, 'to', join(target, mod))
}
