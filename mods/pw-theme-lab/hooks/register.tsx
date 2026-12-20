// /themes: flip through the colour themes and see each one on the running session at once.
// The built-in /theme list only shows names, so trying five themes means opening it five times.
//
// How: Claude Code lets a mod set its own built-in themes but refuses a custom one, and it does not repaint
// when settings.json is edited. It does reload a theme file that changes. So the person picks one theme,
// "PW Flip", once, and each flip rewrites that one file to hold the next theme's colours.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Browse } from '../types'
import { begin, everyTheme, flipFile, label, line, showing, shown, step, FLIP } from './browse'

const browse = atom({ plugin: 'pw-theme-lab', key: 'browse' } as const, null as Browse | null)

// A copy of the stored value. A key at the prompt waits 50 ms at most for its hook, so the hook
// reads this and never waits on the engine.
let live: Browse | null = null
let isChanging = false

/** Rewrite the flip file so it looks like `value`. */
async function paint($: EngineInterface, dir: string, value: string): Promise<void> {
  const source = value.startsWith('custom:') ? String(await $.fs.read(`${dir}/${value.slice('custom:'.length)}.json`)) : null

  await $.fs.write(`${dir}/${FLIP}.json`, flipFile(value, source))
}

async function start($: EngineInterface): Promise<string> {
  const row = (await $.config.list()).find(one => one.key === 'theme')
  const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))

  if (row === undefined || typeof row.value !== 'string' || home === undefined) {
    return 'This Claude Code has no theme setting or home folder a mod can read.'
  }

  const dir = `${home}/.claude/themes`
  const files = (await $.fs.list(dir).catch(() => [])).filter(one => one.kind === 'file').map(one => one.name)
  const options = everyTheme(row.options ?? [], files)

  if (row.value !== `custom:${FLIP}`) {
    // The one step only the person can take. The flip file is made to look like the theme in use, so picking it changes nothing on screen.
    const now = options.includes(row.value) ? row.value : 'dark'

    await paint($, dir, now)

    return `One step first, and only once: open /theme and pick "PW Flip: ${label(now)}" (it looks like the theme you have now). Then type /themes again and the arrow keys will change the theme at once.`
  }

  const flipText = files.includes(`${FLIP}.json`) ? String(await $.fs.read(`${dir}/${FLIP}.json`)) : ''
  const next = begin(options, showing(flipText, options), dir)

  if (next === null) {
    return 'Fewer than two themes were found, so there is nothing to flip through.'
  }

  live = next
  await update($, browse, () => next)

  return `${line(next)}. The left and right arrow keys change the theme at once. Type /themes to keep the one showing, or /themes back to return to ${label(next.original)}.`
}

async function flip($: EngineInterface, by: number): Promise<void> {
  if (live === null || isChanging) {
    return
  }

  isChanging = true

  try {
    const next = step(live, by)

    // Moves on even when one theme cannot be read, so a single bad file cannot block the way past it.
    live = next
    await update($, browse, () => next)
    await paint($, next.dir, shown(next)).catch((error: unknown) => $.ui.toast(`${label(shown(next))} could not be shown: ${String(error)}`))
  } finally {
    isChanging = false
  }
}

async function stop($: EngineInterface, isKept: boolean): Promise<string> {
  const was = live

  if (was === null) {
    return 'Not flipping through themes now. Type /themes to start.'
  }

  live = null
  await update($, browse, () => null)

  if (isKept) {
    return `Kept ${label(shown(was))}.`
  }

  try {
    await paint($, was.dir, was.original)

    return `Back to ${label(was.original)}.`
  } catch (error) {
    return `Could not go back to ${label(was.original)}: ${String(error)}`
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'themes', description: 'Flip through the colour themes with the arrow keys and see each one at once', argumentHint: '[back]' })
    live = await read($, browse)

    // A flip an older version began has no folder to write to: end it.
    if (live !== null && typeof live.dir !== 'string') {
      live = null
      await update($, browse, () => null)
    }

    return next(e)
  })

  on('command.run', { command: 'themes' }, async ($, e) => {
    if (live === null) {
      return { text: e.args.trim() === '' ? await start($) : 'Not flipping through themes now. Type /themes to start.' }
    }

    return { text: await stop($, e.args.trim().toLowerCase() !== 'back') }
  })

  // Left and right only, and only during a flip. Enter and Esc stay the prompt's own.
  on('ui.key', { component: 'Prompt', key: ['left', 'right'] }, ($, e, next) => {
    if (live === null || e.ctrl || e.shift || e.meta) {
      return next(e)
    }

    $.clock.after(0, () => void flip($, e.key === 'left' ? -1 : 1).catch(() => undefined))

    return {}
  })

  // A real message ends the flip and keeps what is showing, so the arrow keys go back to editing.
  on('prompt.submit', async ($, e, next) => {
    if (live !== null && !e.text.trimStart().startsWith('/')) {
      await stop($, true)
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, browse)

    if (now === null || e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Box gap="sm">
          <Text bold wrap="truncate-end">
            ◀ {line(now)} ▶
          </Text>
          <Text color="claude">Claude</Text>
          <Text color="suggestion">you</Text>
          <Text color="success">good</Text>
          <Text color="warning">careful</Text>
          <Text color="error">bad</Text>
          <Text color="inactive">quiet</Text>
        </Box>
        <Box gap="sm">
          <Button key="themes-prev" label="◀ Previous" onPress={() => flip($, -1)} />
          <Button key="themes-next" label="Next ▶" onPress={() => flip($, 1)} />
          <Button key="themes-keep" variant="primary" label="✓ Keep" onPress={async () => $.ui.toast(await stop($, true))} />
          <Button key="themes-back" label={`↩ Back to ${label(now.original)}`} onPress={async () => $.ui.toast(await stop($, false))} />
        </Box>
      </Box>
    )
  })
}
