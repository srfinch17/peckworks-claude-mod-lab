import { expect, test } from 'claude-code/testing'

import { bandRows, cells, heatAt, heatBar, shownWidth, describe, drawScene, hints, look, options, RASTER_ROWS, rasterColumns } from '../hooks/scene'
import type { Facts } from '../hooks/scene'
import type { Prefs, View } from '../types'

const NOW = 1_800_000_000_000
const HOUR = 3_600_000
const facts = (over: Partial<Facts>): Facts => ({
  model: 'claude-fable-5-2',
  effort: 'high',
  contextPct: 42,
  contextTokens: 312_000,
  costUsd: 1.234,
  weekPct: 7.4,
  cacheLeftMs: 42 * 60_000,
  cacheTtlMs: HOUR,
  recacheTokens: null,
  isBusy: false,
  isAuto: false,
  renewals: 0,
  fedAt: null,
  ...over,
})
const left = (ms: number | null, over: Partial<Facts> = {}) => look(facts({ cacheLeftMs: ms, ...over }), NOW)

test('the cache is warm, then cooling in the last fifth, then cold', () => {
  expect(left(42 * 60_000).phase).toBe('warm')
  expect(left(42 * 60_000).leftSec).toBe(42 * 60)
  expect(left(13 * 60_000).phase).toBe('warm')
  expect(left(11 * 60_000).phase).toBe('cooling')
  expect(left(-12 * 60_000).phase).toBe('cold')
  expect(left(-12 * 60_000).coldMin).toBe(12)
  // A five-minute cache cools in its last minute, and counts in 15 second steps.
  expect(left(45_000, { cacheTtlMs: 300_000 }).phase).toBe('cooling')
  expect(left(45_000, { cacheTtlMs: 300_000 }).leftSec).toBe(45)
  // Whole minutes round down: the band never promises time the cache does not have.
  expect(left(121_000).leftSec).toBe(120)
  expect(left(41 * 60_000 + 59_000).leftSec).toBe(41 * 60)
  expect(left(null).phase).toBe('none')
  expect(left(42 * 60_000, { isBusy: true }).phase).toBe('working')
})

test('the figures are rounded to what the words show, and missing ones say so', () => {
  const scene = left(42 * 60_000)

  expect(scene.model).toBe('fable-5-2')
  expect(scene.costUsd).toBe(1.23)
  expect(describe(scene)).toBe('The cache is warm: 42 min left, 312k tokens held. Model fable-5-2, thinking high, context 42%, estimated cost ~$1.23.')

  const bare = left(null, { effort: null, contextPct: null, contextTokens: null, costUsd: null })

  expect(describe(bare)).toMatch(/thinking --, context --, estimated cost --\./)
  // Auto feed's logs: what it will still do by itself.
  expect(left(60_000, { isAuto: true, renewals: 1 }).logsLeft).toBe(2)
  expect(left(60_000, { isAuto: true, cacheTtlMs: 300_000, renewals: 3 }).logsLeft).toBe(9)
  // The week's usage is rounded; an account that reports none, and a scene stored before the figure existed, say so.
  expect(scene.weekPct).toBe(7)
  expect(bandRows(left(null, { weekPct: null }))[1]?.map(run => run.text).join('')).toMatch(/week --$/)
  expect(bandRows({ ...scene, weekPct: undefined })[1]?.map(run => run.text).join('')).toMatch(/week --$/)
  // A status line's width is what shows: colour and link codes take no room, and the widest line counts.
  expect(shownWidth('\x1b[94mcwd: here\x1b[0m\n\x1b]8;;https://example.test\x07no remote\x1b]8;;\x07 ⎇ main')).toBe(16)
  expect(shownWidth(null)).toBe(0)
  // A meter runs cool to hot: one lit cell is the coolest colour, a full one ends on the hottest, and the number takes the colour reached.
  expect(heatBar(10).map(run => run.text).join('')).toBe('█░░░░░░░░░')
  expect(heatBar(100)).toHaveLength(10)
  expect(heatBar(100).at(-1)?.color).toBe(heatAt(100))
  expect(heatAt(100)).not.toBe(heatAt(10))
  expect(heatBar(0).map(run => run.text).join('')).toBe('░░░░░░░░░░')
  // With a pet beside the prompt the band's one line ends at the cache figure: the pet's bubble lands where the quip was.
  expect(bandRows(scene, true, true)[0]?.map(run => run.text).join('')).toBe('▲ cache WARM · 42 min left')
  expect(bandRows(scene, true)[0]?.map(run => run.text).join('')).toMatch(/42 min left · “/)
  // A stuffed context has its own lines.
  expect(left(42 * 60_000, { contextPct: 91 }).quip).toMatch(/stuffed|pop|burst/)
})

const STATES = [left(42 * 60_000), left(42 * 60_000, { fedAt: NOW - 3000 }), left(7 * 60_000), left(-12 * 60_000), left(null, { contextTokens: 0 }), left(1, { isBusy: true })]

test('the picture has no hole, burns from where the cache is, and holds still inside a minute', () => {
  for (const scene of STATES) {
    const svg = drawScene(scene)

    for (const hole of ['undefined', 'NaN', 'null']) {
      expect(svg.includes(hole)).toBe(false)
    }
  }

  // 42 minutes left of an hour: the flame's one long animation starts 1080 seconds in.
  expect(drawScene(left(42 * 60_000)).includes('animation:burn 3600s linear -1080s both')).toBe(true)
  // Twenty seconds later the words are the same, so the picture is the same string: no redraw.
  expect(drawScene(left(42 * 60_000 - 20_000))).toBe(drawScene(left(42 * 60_000 - 40_000)))
  expect(drawScene(left(-12 * 60_000)).includes('animation:burn')).toBe(false)
  // A model name cannot break the picture.
  expect(drawScene(left(60_000, { model: '<b>&' })).includes('&lt;b&gt;&amp;')).toBe(true)
})

test('the terminal grid is the size it says, and it moves', () => {
  for (const scene of STATES) {
    for (const dudes of [1, 3]) {
      // Three u32 a cell, four bytes each, base64 of that.
      // Every frame of every act: one that throws, or draws a wrong size, fails here.
      for (let t = 0; t < 80; t += 1) {
        expect(cells(scene, t, dudes)).toHaveLength(Math.ceil((rasterColumns(dudes) * RASTER_ROWS * 12) / 3) * 4)
      }
    }
  }

  const frames = new Set(Array.from({ length: 16 }, (_, t) => cells(left(42 * 60_000), t, 3)))

  expect(frames.size > 1).toBe(true)
})

test('the options fit the moment', () => {
  expect(options('cooling', false).map(one => one.label)).toEqual(['+ Keep warm', '↻ Auto: off', '▼ Compact', '? ELI5', '✓ Wrap up'])
  expect(options('cold', true).map(one => one.act)).toEqual(['compact', 'feed', 'auto', 'eli5', 'wrapup'])
  expect(options('working', true).map(one => one.label)).toEqual(['↻ Auto: on'])
  // Every button says what it will do, and the hint line names each by its icon.
  expect(hints('cooling', false)).toBe('+ renew the cache now, small cost · ↻ renew it for me, a few times · ▼ summarize the chat to shrink it · ? explain the last answer simply · ✓ save what matters and close out')
  expect(hints('cold', true)).toMatch(/full price.*stop renewing/)
})

const stored = (scene: ReturnType<typeof look>): View => ({ key: 'k', scene, svg: drawScene(scene), alt: describe(scene) })
const PREFS: Prefs = { isAuto: false, renewals: 0, isHidden: false }
const BAND = {
  plugin: 'pw-claude-mod-base',
  component: 'AbovePrompt',
  requestId: 'band',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 120, scroll: { offset: 0, bodyRows: 5 }, view: {} },
} as const
const PANE = {
  plugin: 'pw-claude-mod-base',
  component: 'Pane',
  requestId: 'pw-base',
  props: { title: 'PW Base', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

test('the band shows the figures and the buttons, with the Claudes on a terminal only', async ($, on) => {
  let prefs = PREFS

  on('state.get', (_, e) => ({ value: { value: (e.key === 'view' ? stored(left(7 * 60_000)) : prefs) as never, version: prefs.isHidden ? 2 : 1 } }))

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })

    const isTerminal = surface === 'terminal'

    // A terminal keeps the fire's figure in the band, the rest being under the prompt; the apps get all of them.
    expect((await ui.find({ type: 'Text', text: /cache COOLING/ }))?.text).toMatch(isTerminal ? /^△ cache COOLING · 7 min left · “/ : /^△ cache COOLING · 7 min left · \$ cost ~1\.23/)
    expect((await ui.find({ type: 'Text', text: /▦ context/ }))?.text).toBe(isTerminal ? undefined : '▦ context ████░░░░░░ 42% · ◷ week █░░░░░░░░░ 7%')
    expect((await ui.find({ type: 'Text', text: /thinking high/ }))?.text ?? '').toMatch(isTerminal ? /^$/ : /^◆ fable-5-2 · ✦ thinking high/)
    expect((await ui.findAll({ type: 'Button' })).map(one => one.props.label)).toEqual(['+ Keep warm', '↻ Auto: off', '▼ Compact', '? ELI5', '✓ Wrap up'])
    expect((await ui.find({ type: 'Text', text: /\+ renew/ }))?.text).toBe(isTerminal ? '+ renew now · ▼ shrink chat · ? explain simply · ✓ save and close' : hints('cooling', false))
    expect((await ui.findAll({ type: 'Raster' })).length).toBe(isTerminal ? 1 : 0)
    await ui.unmount()
  }

  // Under the prompt, on a terminal: the person's own status line at the left, the figures at the right.
  for (const columns of [140, 80]) {
    const status = await $.ui.mount({
      plugin: 'pw-claude-mod-base',
      component: 'StatusLine',
      requestId: 'status',
      surface: 'terminal',
      props: { text: 'cwd: somewhere', isManaged: false, isWorking: false, maxRows: 5, columns },
    })

    expect((await status.find({ type: 'Text', text: /thinking high/ }))?.text).toBe('◆ fable-5-2 · ✦ thinking high · $ cost ~1.23')
    expect((await status.find({ type: 'Text', text: /▦ context/ }))?.text).toBe('▦ context ████░░░░░░ 42% · ◷ week █░░░░░░░░░ 7%')
    // The person's own status line is still in the tree, drawn by the engine.
    expect(JSON.stringify(await status.drawn())).toMatch(/"type":"engine"/)
    await status.unmount()
  }

  // Hidden: the mod draws nothing of its own.
  prefs = { ...PREFS, isHidden: true }

  const hidden = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect(await hidden.findAll({ type: 'Button' })).toHaveLength(0)
  await hidden.unmount()
})

test('the pane is the picture alone as a widget, picture and buttons docked, words on a terminal', async ($, on) => {
  const scene = left(7 * 60_000)

  on('state.get', (_, e) => ({ value: { value: (e.key === 'view' ? stored(scene) : PREFS) as never, version: 1 } }))

  const widget = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement: 'widget' }, surface: 'desktop' })

  expect(await widget.find({ type: 'Svg' })).toBeDefined()
  expect(await widget.findAll({ type: 'Button' })).toHaveLength(0)
  await widget.unmount()

  const docked = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect(await docked.find({ type: 'Svg' })).toBeDefined()
  expect(await docked.findAll({ type: 'Button' })).toHaveLength(5)
  await docked.unmount()

  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await terminal.find({ type: 'Svg' })).toBeUndefined()
  expect((await terminal.find({ type: 'Text', text: /cooling/ }))?.text).toBe(describe(scene))
  await terminal.unmount()
})
