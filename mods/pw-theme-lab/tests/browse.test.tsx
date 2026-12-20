// /themes: each flip rewrites the one flip file to hold the next theme's colours, and back restores the first.
import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { begin, everyTheme, flipFile, label, line, showing, shown, step } from '../hooks/browse'

const BUILT_IN = ['auto', 'dark', 'light']
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 120, scroll: { offset: 0, bodyRows: 5 }, view: {} }
const DIR = 'C:/home/.claude/themes'

// Stands in for the engine: the theme setting, and a themes folder kept in memory. Gives back the folder.
function world(on: On, current: string, files: Record<string, string>) {
  on('command.register', () => ({ value: { command: 'themes' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  on('env.get', () => ({ value: 'C:/home' }))
  on('config.list', () => ({ value: [{ key: 'theme', label: 'Theme', kind: 'choice', value: current, options: BUILT_IN, provider: { plugin: 'engine', tier: 'core' }, isLocked: false }] as never }))
  // The engine may hand a path back with either kind of slash, so the folder is kept by file name.
  const name = (path: string) => path.replace(/\\/g, '/').split('/').pop() ?? ''

  on('fs.list', () => ({ value: Object.keys(files).map(one => ({ name: one, kind: 'file' })) as never }))
  on('fs.read', (_, e) => {
    const text = files[name(e.path)]

    if (text === undefined) {
      throw new Error('no such file')
    }

    return { value: text as never }
  })
  on('fs.write', (_, e) => {
    files[name(e.path)] = e.text

    return { value: undefined }
  })

  return files
}

const flip = (files: Record<string, string>) => JSON.parse(files['pw-flip.json'] ?? '{}') as { name: string; base: string; overrides: Record<string, string> }

test('names, the list, the flip file and going round both ends', () => {
  expect(label('custom:pw-rainy-arcade')).toBe('PW Rainy Arcade')
  expect(label('dark-daltonized')).toBe('Dark Daltonized')
  // No `auto`, no flip file, custom themes after the built-in ones in name order.
  expect(everyTheme(BUILT_IN, ['pw-zeta.json', 'pw-flip.json', 'pw-alien.json', 'notes.txt'])).toEqual(['dark', 'light', 'custom:pw-alien', 'custom:pw-zeta'])
  // A built-in is itself with nothing changed; a custom theme keeps its base and its colours.
  expect(JSON.parse(flipFile('light', null))).toEqual({ name: 'PW Flip: Light', base: 'light', overrides: {} })
  expect(JSON.parse(flipFile('custom:pw-alien', '{"name":"PW Alien","base":"dark","overrides":{"claude":"#35f06a"}}'))).toEqual({ name: 'PW Flip: PW Alien', base: 'dark', overrides: { claude: '#35f06a' } })
  expect(showing(flipFile('custom:pw-alien', '{}'), ['dark', 'custom:pw-alien'])).toBe(1)
  expect(showing('not json', ['dark', 'light'])).toBe(0)

  const first = begin(['dark', 'light', 'custom:pw-alien'], 1, DIR)!

  expect(line(first)).toBe('Theme 2 of 3: Light')
  expect(shown(step(step(first, 1), 1))).toBe('dark')
  expect(shown(step(step(first, -1), -1))).toBe('custom:pw-alien')
  expect(begin(['dark'], 0, DIR)).toBe(null)
})

test('the first /themes makes the flip file look like the theme in use and asks for the one pick', async ($, on) => {
  const files = world(on, 'light', { 'pw-alien.json': '{"name":"PW Alien","base":"dark","overrides":{"claude":"#35f06a"}}' })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(JSON.stringify(await $.command.run({ command: 'themes', args: '' } as never))).toMatch(/open \/theme and pick \\"PW Flip: Light\\"/)
  expect(flip(files)).toEqual({ name: 'PW Flip: Light', base: 'light', overrides: {} })
})

test('with PW Flip picked, each Next repaints the flip file, and back restores the theme it began on', async ($, on) => {
  const alien = '{"name":"PW Alien","base":"dark","overrides":{"claude":"#35f06a"}}'
  const files = world(on, 'custom:pw-flip', {
    'pw-alien.json': alien,
    'pw-zeta.json': '{"name":"PW Zeta","base":"light","overrides":{"claude":"#112233"}}',
    'pw-flip.json': flipFile('custom:pw-alien', alien),
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // dark, light, pw-alien, pw-zeta: it starts on the one the flip file shows.
  expect(JSON.stringify(await $.command.run({ command: 'themes', args: '' } as never))).toMatch(/Theme 3 of 4: PW Alien/)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ plugin: 'pw-theme-lab', component: 'AbovePrompt', requestId: 'band', surface, props: BAND })

    await ui.press({ key: 'themes-next' })
    expect((await ui.find({ type: 'Text', text: /Theme/ }))?.text).toMatch(/PW Zeta|Dark/)
    await ui.unmount()
  }

  // alien -> zeta -> round the end to the built-in dark
  expect(flip(files)).toEqual({ name: 'PW Flip: Dark', base: 'dark', overrides: {} })
  // The themes themselves are never written to.
  expect(files['pw-alien.json']).toBe(alien)

  expect(JSON.stringify(await $.command.run({ command: 'themes', args: 'back' } as never))).toMatch(/Back to PW Alien/)
  expect(flip(files).overrides).toEqual({ claude: '#35f06a' })
  expect(JSON.stringify(await $.command.run({ command: 'themes', args: 'back' } as never))).toMatch(/Not flipping/)
})

test('/themes a second time keeps what is showing, and a theme file that cannot be read does not block the way', async ($, on) => {
  const files = world(on, 'custom:pw-flip', { 'pw-flip.json': flipFile('light', null), 'pw-broken.json': 'not json' })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'themes', args: '' } as never)

  const ui = await $.ui.mount({ plugin: 'pw-theme-lab', component: 'AbovePrompt', requestId: 'band', surface: 'terminal', props: BAND })

  // light -> the broken one (the flip file stays as it was) -> round to dark
  await ui.press({ key: 'themes-next' })
  expect(flip(files).name).toBe('PW Flip: Light')
  await ui.press({ key: 'themes-next' })
  await ui.unmount()
  expect(JSON.stringify(await $.command.run({ command: 'themes', args: '' } as never))).toMatch(/Kept Dark/)
  expect(flip(files).name).toBe('PW Flip: Dark')
})
