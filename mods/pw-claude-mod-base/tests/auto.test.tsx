// The part that spends tokens: when a keep-warm request goes out, and when Auto must stop.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { PROMPTS } from '../hooks/scene'

const NOW = 1_800_000_000_000
const FIVE_MIN = 300_000

// Stands in for the engine beneath the mod: a five-minute cache that the session itself never
// renews, and a keep-warm request answered by `fork`. Gives back how many requests went out.
function world(on: On, fork: () => unknown, rateLimits: { kind: string; percentUsed: number }[] = [], limit?: number) {
  const sent = { count: 0 }

  mock.store(on)
  on('command.register', () => ({ value: { command: 'pwbase' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.info', () => ({ value: { transcriptPath: '' } }))
  on('session.model', () => ({ value: 'claude-fable-5-2' }))
  on('session.usage', () => ({
    value: { startedAt: NOW, context: { window: 1_000_000, tokens: 300_000, percent: 30, ...(limit === undefined ? {} : { breakdown: { rawMaxTokens: limit } as never }) }, rateLimits, promptCache: { isWarm: true, expiresAt: NOW + FIVE_MIN, ttl: '5m' as const } },
  }))
  on('ui.toast', () => ({ value: undefined }))
  on('model.fork', () => {
    sent.count += 1

    return { value: fork() as never }
  })

  return sent
}

test('Auto renews a five-minute cache 12 times with no message from the person, then stops', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent = world(on, () => ({ isAnswered: true, text: 'ok', usage: { cache_read_input_tokens: 300_000, cache_creation_input_tokens: 0 } }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // Only the command and its word matter to the mod; the engine's own fields are left out.
  await $.command.run({ command: 'pwbase', args: 'auto' } as never)

  // Not due yet: more than 45 seconds are left.
  await clock.advance(4 * 60_000)
  expect(sent.count).toBe(0)

  // Due in the last 45 seconds, and again near the end of each lifetime it bought.
  await clock.advance(60_000)
  expect(sent.count).toBe(1)

  // Twenty lifetimes on, with nobody there: 12 in all, and not one more.
  await clock.advance(20 * FIVE_MIN)
  expect(sent.count).toBe(12)
})

test('the week figure is the seven-day window the engine reports, not the five-hour one', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })

  world(on, () => ({ isAnswered: true, text: 'ok' }), [{ kind: 'five_hour', percentUsed: 80 }, { kind: 'seven_day', percentUsed: 41.6 }], 400_000)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // The first look runs 200 ms after the start.
  await clock.advance(300)

  const ui = await $.ui.mount({
    plugin: 'pw-claude-mod-base',
    component: 'AbovePrompt',
    requestId: 'band',
    surface: 'desktop',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 120, scroll: { offset: 0, bodyRows: 5 }, view: {} },
  })

  expect((await ui.find({ type: 'Text', text: /week/ }))?.text).toMatch(/◷ week ████░░░░░░ 42%$/)
  // The context is measured against the compaction window the person set, not the model's million: 300k of 400k.
  expect((await ui.find({ type: 'Text', text: /context/ }))?.text).toMatch(/▦ context ████████░░ 75% of 400k · /)
  await ui.unmount()
})

test('a keep-warm request that fails turns Auto off instead of trying again every five seconds', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent = world(on, () => {
    throw new Error('network down')
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // Only the command and its word matter to the mod; the engine's own fields are left out.
  await $.command.run({ command: 'pwbase', args: 'auto' } as never)
  await clock.advance(FIVE_MIN)
  expect(sent.count).toBe(1)

  // Pressed by hand, the reason is said.
  expect(JSON.stringify(await $.command.run({ command: 'pwbase', args: 'now' } as never))).toMatch(/Keep warm failed/)
})

test('/wrapup and the two buttons each send their message once', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })

  world(on, () => ({ isAnswered: true, text: 'ok' }))

  const sent: unknown[] = []

  on('prompt.submit', (_, e) => {
    sent.push(e.text)

    return { text: e.text }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'wrapup', args: '' } as never)
  // The message goes out just after the command has answered.
  await clock.advance(1000)
  expect(sent).toEqual([PROMPTS.wrapup])

  const ui = await $.ui.mount({
    plugin: 'pw-claude-mod-base',
    component: 'AbovePrompt',
    requestId: 'band',
    surface: 'desktop',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 120, scroll: { offset: 0, bodyRows: 5 }, view: {} },
  })

  await ui.press({ key: 'band-eli5' })
  await ui.press({ key: 'band-wrapup' })
  await clock.advance(1000)
  expect(sent).toEqual([PROMPTS.wrapup, PROMPTS.eli5, PROMPTS.wrapup])
  await ui.unmount()
})

test('an installed update shows a button that opens the helper first, then moves the chat to the background', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const did: string[] = []

  world(on, () => ({ isAnswered: true, text: 'ok' }))
  on('session.version', () => ({ value: { version: '2.1.346' } }))
  on('command.list', () => ({ value: [] }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: 'C:/mod', CLAUDE_CODE_SESSION_ID: 'abc', CLAUDE_PROJECT_DIR: 'C:/repo' } }))
  on('process.run', (_, e) => {
    did.push(e.argv.join(' '))

    return { value: { exitCode: 0, stdout: '2.1.347 (Claude Code)', stderr: '' } as never }
  })
  on('command.run', { command: 'background' }, () => {
    did.push('/background')

    return { text: '' }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(6000)

  const ui = await $.ui.mount({
    plugin: 'pw-claude-mod-base',
    component: 'AbovePrompt',
    requestId: 'band',
    surface: 'desktop',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 120, scroll: { offset: 0, bodyRows: 5 }, view: {} },
  })

  expect((await ui.find({ key: 'band-update' }))?.props.label).toBe('⇧ Update to 2.1.347')
  await ui.press({ key: 'band-update' })
  expect(did).toHaveLength(3)
  expect(did[1]).toMatch(/reattach\.ps1 -SessionId abc/)
  expect(did[2]).toBe('/background')
  await ui.unmount()
})
