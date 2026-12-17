// Checks every mod in mods/ (or the ones named): type check, `claude plugin validate`, `claude plugin test`.
//   node tools/check.mjs [mod-name ...]
// Exits non-zero on the first thing that fails. Run it before a mod is loaded or committed.
import { execSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tools = dirname(fileURLToPath(import.meta.url))
const root = dirname(tools)
const mods = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(join(root, 'mods'))
const run = (command, cwd = root) => {
  console.log(`\n> ${command}`)
  execSync(command, { cwd, stdio: 'inherit' })
}

// The engine's API types. The plugin-authoring skill writes them to a temp folder each time it
// loads; the newest copy found is kept in tools/types/ (not committed: it belongs to one build).
const kept = join(tools, 'types', 'claude-code.d.ts')
const skills = join(tmpdir(), 'claude', 'bundled-skills')
const found = !existsSync(skills)
  ? []
  : readdirSync(skills)
      .flatMap(version => readdirSync(join(skills, version)).map(hash => join(skills, version, hash, 'plugin-authoring', 'types', 'claude-code.d.ts')))
      .filter(existsSync)
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)

if (found[0] !== undefined) {
  mkdirSync(dirname(kept), { recursive: true })
  copyFileSync(found[0], kept)
} else if (!existsSync(kept)) {
  console.error('No engine types found. In Claude Code, load the plugin-authoring skill once (it writes them), then run this again.')
  process.exit(1)
}

if (!existsSync(join(tools, 'node_modules', 'typescript'))) {
  run('npm install --no-audit --no-fund', tools)
}

// Which build's API the mods are checked against: an old file here passes code a newer engine refuses.
console.log(`\nEngine types: ${readFileSync(kept, 'utf8').split('\n', 1)[0]}`)
run('npx tsc -p tsconfig.json', tools)

for (const mod of mods) {
  run(`claude plugin validate "${join(root, 'mods', mod)}"`)
  // A plugin with no hooks module has no mod tests; one with a lab checks itself by building.
  if (existsSync(join(root, 'mods', mod, 'hooks'))) {
    run(`claude plugin test "${join(root, 'mods', mod)}"`)
  }

  if (existsSync(join(root, 'mods', mod, 'lab', 'build.mjs'))) {
    run(`node "${join(root, 'mods', mod, 'lab', 'build.mjs')}"`)
  }
}

// The parts gallery runs the base mod's scene module: building it proves the two still fit.
run(`node "${join(root, 'gallery', 'build.mjs')}"`)

console.log(`\nAll checks passed: ${mods.join(', ')}`)
