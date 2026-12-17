import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Prefs, Scene, View } from '../types'
import { bandRows, cap, cells, describe, drawScene, hints, look, options, shownWidth, statusRows, PROMPTS, RASTER_ROWS, rasterColumns, thousands } from './scene'
import type { Act } from './scene'

const PANE = 'pw-base'
const TITLE = 'PW Base'
const TICK_MS = 5000
const FRAME_MS = 200
const UPDATE_CHECK_MS = 600_000
// Under this size a cold cache is not worth a word.
const WORTH_SAYING = 20_000
// The one message the keep-warm request adds after the conversation. Its reply is thrown away.
const PING = 'Cache keep-warm ping. You have no tools here. Do not think it over: reply with the single word ok.'

const prefs = atom({ plugin: 'pw-claude-mod-base', key: 'prefs' } as const, { isAuto: false, renewals: 0, isHidden: false } as Prefs)
const view = atom({ plugin: 'pw-claude-mod-base', key: 'view' } as const, { key: '', scene: null, svg: '', alt: 'PW Base is starting.' } as View)

let isStarted = false
let isAnimating = false
let isBusy = false
let isTicking = false
let isFeeding = false
// How hard the main conversation's last request thought; the engine says it per request.
let effort: string | null = null
// The engine may stop reporting an expiry once the cache has run out: the last one seen says how long ago.
let lastExpiry: number | null = null
// A feed renews the cache with a request of the mod's own: when it last did, and until when that holds.
let fedAt: number | null = null
let fedUntil = 0
// The installed Claude Code version, when this session runs another one.
let newVersion: string | null = null
// The phase the person was last told about; null until the first look after a load, which says nothing.
let toldPhase: Scene['phase'] | null = null
// What the terminal's animation repaints: the scene on screen, and where the band drew its grid.
let shown: Scene | null = null
let band: { id: string; dudes: number } | null = null
let frame = 0
// The window the context is measured against: the model's, or a smaller one the person set for compaction.
// Asked for once a minute: the engine's plain figures measure against the model's window alone.
let contextLimit: number | null = null
let looks = 0
// The width the row under the prompt was last given. Something beside the prompt (a /buddy pet) takes its room from that row.
let statusColumns: number | null = null
// The band's width less the row's, from which something is taken to be beside the prompt.
const PET_ROOM = 8

const minutes = (ms: number) => (ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`)

// Reads the engine's figures, draws the scene as it is now, and stores it only when it differs.
async function redraw($: EngineInterface): Promise<{ scene: Scene; leftMs: number | null; ttlMs: number }> {
  const now = await $.clock.now()
  const usage = await $.session.usage()
  const cache = usage.promptCache
  const mine = await read($, prefs)

  if (cache === undefined) {
    // No cache at all: a new or cleared conversation.
    lastExpiry = null
    fedUntil = 0
  } else if (cache.expiresAt !== undefined) {
    lastExpiry = cache.expiresAt
  }

  const expiry = lastExpiry === null && fedUntil === 0 ? null : Math.max(lastExpiry ?? 0, fedUntil)
  const leftMs = expiry === null ? null : expiry - now
  const ttlMs = cache?.ttl === '1h' ? 3_600_000 : 300_000
  const scene = look(
    {
      model: await $.session.model(),
      effort,
      // Against the limit that applies: a context at 140k of a 400k compaction window is 35% full, not 14%.
      contextPct: contextLimit !== null && usage.context.tokens !== undefined ? (usage.context.tokens / contextLimit) * 100 : (usage.context.percent ?? null),
      contextLimit: contextLimit ?? usage.context.window,
      contextTokens: usage.context.tokens ?? null,
      costUsd: usage.cost?.usd ?? null,
      // An account may report no seven-day window, or no list at all.
      weekPct: (usage.rateLimits ?? []).find(one => one.kind === 'seven_day')?.percentUsed ?? null,
      cacheLeftMs: leftMs,
      cacheTtlMs: ttlMs,
      recacheTokens: cache?.recacheTokens ?? null,
      isBusy,
      isAuto: mine.isAuto,
      renewals: mine.renewals,
      fedAt,
      update: newVersion,
    },
    now,
  )
  const key = JSON.stringify(scene)

  shown = scene

  if ((await read($, view)).key !== key) {
    await update($, view, () => ({ key, scene, svg: drawScene(scene), alt: describe(scene) }))
  }

  return { scene, leftMs, ttlMs }
}

// Feeds the fire: asks the model one throwaway question over the conversation as it was last
// sent, so the API reads it back from the cache, which renews the cache's lifetime.
// Says in words what the request's own usage numbers showed.
async function feed($: EngineInterface, isAuto: boolean): Promise<string> {
  if (isFeeding) {
    return 'A keep-warm request is already on its way.'
  }

  if (isBusy) {
    return 'A turn is running, so the cache is in use and needs no keep-warm.'
  }

  isFeeding = true

  try {
    const at = await $.clock.now()
    const ttlMs = (await $.session.usage()).promptCache?.ttl === '1h' ? 3_600_000 : 300_000
    // No effort is named: naming one can write the whole conversation to the cache a second
    // time on some models, the very cost this avoids.
    const reply = await $.model.fork({ prompt: PING })
    const readBack = reply.isAnswered ? (reply.usage.cache_read_input_tokens ?? 0) : 0
    const written = reply.isAnswered ? (reply.usage.cache_creation_input_tokens ?? 0) : 0

    if (readBack === 0 && written === 0) {
      if (isAuto) {
        await update($, prefs, old => ({ ...old, isAuto: false }))
      }

      return `${reply.isAnswered ? 'The request went out, but the cache was neither read nor written, so nothing changed.' : `Keep warm did not work (${reply.reason}).`}${isAuto ? ' Auto switched itself off.' : ''}`
    }

    fedAt = at
    fedUntil = at + ttlMs

    if (isAuto) {
      await update($, prefs, old => ({ ...old, renewals: old.renewals + 1 }))
    }

    return readBack >= written
      ? `Kept warm: ${thousands(readBack)} tokens read back from the cache, so it holds for another ${minutes(ttlMs)}.`
      : `Relit: ${thousands(written)} tokens written to the cache at full price. It holds for ${minutes(ttlMs)} from now.`
  } catch (error) {
    // A request that fails must be heard, and must not be tried again every five seconds.
    if (isAuto) {
      await update($, prefs, old => ({ ...old, isAuto: false }))
    }

    return `Keep warm failed (${error instanceof Error ? error.message : String(error)}).${isAuto ? ' Auto switched itself off.' : ''}`
  } finally {
    isFeeding = false
    await redraw($).catch(() => undefined)
  }
}

// One look, every five seconds: redraw, say a change once, and keep the cache warm if Auto is on and it is due.
async function tick($: EngineInterface) {
  if (isTicking) {
    return
  }

  isTicking = true

  try {
    // summary is worked out on this machine: it sends no request.
    if (looks++ % 12 === 0) {
      contextLimit = (await $.session.usage({ breakdown: 'summary' }).catch(() => null))?.context.breakdown?.rawMaxTokens ?? contextLimit
    }

    const { scene, leftMs, ttlMs } = await redraw($)
    const mine = await read($, prefs)
    const isCovered = mine.isAuto && mine.renewals < cap(ttlMs)

    if (scene.phase !== toldPhase) {
      const isFirst = toldPhase === null

      toldPhase = scene.phase

      if (!isFirst && scene.tokens >= WORTH_SAYING && (scene.phase === 'cold' || (scene.phase === 'cooling' && !isCovered))) {
        $.ui.toast(`${describe(scene)} ${scene.phase === 'cold' ? 'Compact first, or just carry on.' : 'Press Keep warm to keep it, or compact now while it is cheap.'}`, { timeoutMs: 12_000 })
      }
    }

    // Late enough not to waste the lifetime, early enough for the request to land: the last
    // twentieth of it, and at least 45 seconds.
    const isDue = leftMs !== null && leftMs > 0 && leftMs < Math.max(45_000, ttlMs * 0.05)

    if (!mine.isAuto || !isDue || isBusy || isFeeding) {
      return
    }

    if (isCovered) {
      $.ui.toast(await feed($, true))
    } else {
      await update($, prefs, old => ({ ...old, isAuto: false }))
      $.ui.toast(`PW Base: kept the cache warm ${cap(ttlMs)} times with no message from you, so Auto stopped.`)
    }
  } catch {
    // A look that failed is tried again in five seconds.
  } finally {
    isTicking = false
  }
}

// The terminal's animation: repaints the band's grid in place, with no redraw.
function animate($: EngineInterface) {
  frame += 1

  if (band === null || shown === null) {
    return
  }

  // A band that is gone refuses the repaint: wait for its next drawing to say where it is.
  $.ui.blit({ requestId: band.id, key: 'dudes', cells: cells(shown, frame, band.dudes) }).catch(() => {
    band = null
  })
}

// An update lands on disk while the session runs on: compare the two versions.
async function checkUpdate($: EngineInterface) {
  const running = (await $.session.version()).version
  const installed = /^\d+\.\d+\.\d+/.exec((await $.process.run(['claude', '--version'])).stdout)?.[0]

  newVersion = installed === undefined || running.startsWith(installed) ? null : installed
}

// Restarts this chat on the installed version. Claude Code's own /restart where it has one (macOS, Linux).
// On Windows: a helper window waits, the chat moves to the background, and the helper restarts and opens it.
async function restart($: EngineInterface): Promise<string> {
  try {
    if ((await $.command.list()).some(one => one.name === 'restart')) {
      await $.command.run({ command: 'restart' })

      return 'Restarting on the new version.'
    }

    const env = await $.process.hookEnv()
    const script = `${env.CLAUDE_PLUGIN_ROOT}/tools/reattach.ps1`
    const { exitCode, stderr } = await $.process.run([
      'cmd', '/c', 'start', 'Claude update', 'powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit',
      '-File', script, '-SessionId', env.CLAUDE_CODE_SESSION_ID ?? '', '-Cwd', env.CLAUDE_PROJECT_DIR ?? '',
    ])

    if (exitCode !== 0) {
      return `Could not open the helper window, so nothing was restarted (${stderr.trim()}).`
    }

    await $.command.run({ command: 'background' })

    return 'Moving this chat to the new version. It reopens in the new window.'
  } catch (error) {
    return `The restart did not start (${error instanceof Error ? error.message : String(error)}). This chat is untouched.`
  }
}

// What a button, or a word after /pwbase, does. Answers in words.
async function act($: EngineInterface, what: Act): Promise<string> {
  switch (what) {
    case 'feed':
      return feed($, false)
    case 'auto': {
      const isOn = !(await read($, prefs)).isAuto

      await update($, prefs, old => ({ ...old, isAuto: isOn, renewals: 0 }))
      await redraw($)

      return isOn
        ? 'Auto is ON. Just before the cache runs out, the conversation is read back from the cache, which renews it. Each time costs a cache read of the whole conversation (a small part of full price, not free). It stops by itself after a few times with no message from you.'
        : 'Auto is OFF. The cache runs down by itself, and you are told when it cools.'
    }
    case 'compact':
      await $.command.run({ command: 'compact' })

      return 'Compacting: the conversation is being summarized, so every message after this one is small.'
    case 'update':
      return restart($)
    case 'eli5':
    case 'wrapup':
      // Not awaited: the call settles only when the message enters, which can be a whole turn away.
      void $.prompt
        .submit({ text: PROMPTS[what], asUser: true, consent: what === 'eli5' ? 'Pressed ELI5' : 'Asked to wrap up' })
        .catch(error => $.ui.toast(`Could not send it (${error instanceof Error ? error.message : String(error)}).`))

      return what === 'eli5' ? 'Asked Claude to explain the last answer simply.' : 'Asked Claude to close out the session.'
  }
}

const openPane = ($: EngineInterface, isBig: boolean) =>
  $.ui.open(isBig ? { id: PANE, title: TITLE } : { id: PANE, title: TITLE, placement: 'widget' })

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'pwbase',
      description: 'Little Claudes by the cache campfire: show it (big), keep the cache warm (now), auto keep-warm on or off (auto), hide or show the band (hide)',
      argumentHint: '[now|auto|big|hide]',
    })
    await $.command.register({
      name: 'wrapup',
      description: 'Close out the session: save at most 3 things worth keeping, fix wrong notes, write the next step',
    })

    // A reload starts the module's own variables over, mid-turn too: ask the engine what is true.
    isBusy = (await $.session.info()).state?.status === 'busy'

    const mine = await read($, prefs)
    // Hidden is the one choice kept across sessions.
    const isHidden = (await $.store.get('isHidden')) === true
    // The apps get the picture as a small widget, once: a reload must not reopen one the person closed.
    const isOpening = e.surface !== null && e.surface !== 'terminal' && mine.hasOpened !== true

    if (isHidden !== mine.isHidden || isOpening) {
      await update($, prefs, old => ({ ...old, isHidden, hasOpened: old.hasOpened === true || isOpening }))
    }

    if (isOpening) {
      void openPane($, false)
    }

    if (!isStarted) {
      isStarted = true
      $.clock.every(TICK_MS, () => void tick($))
      // No button where the version cannot be read.
      $.clock.after(100, () => void checkUpdate($).catch(() => undefined))
      $.clock.every(UPDATE_CHECK_MS, () => void checkUpdate($).catch(() => undefined))
      // The first look runs after this hook returns, so the session's start waits on nothing.
      $.clock.after(200, () => void tick($))
    }

    return next(e)
  })

  on('command.run', { command: 'pwbase' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()

    if (word === 'now') {
      return { text: await act($, 'feed') }
    }

    if (word === 'auto') {
      return { text: await act($, 'auto') }
    }

    if (word === 'hide') {
      const isHidden = !(await read($, prefs)).isHidden

      await update($, prefs, old => ({ ...old, isHidden }))
      await $.store.set('isHidden', isHidden)

      return { text: isHidden ? 'The band is hidden. /pwbase hide brings it back.' : 'The band is back.' }
    }

    await openPane($, word === 'big')
    await redraw($)

    return { text: `${(await read($, view)).alt} Auto is ${(await read($, prefs)).isAuto ? 'on' : 'off'}. Words after /pwbase: now, auto, big, hide.` }
  })

  // Sent just after the command has answered: the engine refuses a message from inside a command, which would wait on itself.
  on('command.run', { command: 'wrapup' }, async $ => {
    $.clock.after(50, () => void act($, 'wrapup'))

    return { text: 'Closing out the session.' }
  })

  // A message from the person: Auto may renew its few times again.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && (await read($, prefs)).renewals > 0) {
      await update($, prefs, old => ({ ...old, renewals: 0 }))
    }

    return next(e)
  })

  // Each request of the main conversation says how hard it thinks. Only read here: the request goes on untouched.
  // (`function*` with `yield*` is the engine's form for this one event, whose answer arrives in pieces.)
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      effort = e.effort === undefined ? null : String(e.effort)
    }

    return yield* next(e)
  })

  // The engine pushes its own figures when one moves: context, cost, the prompt cache.
  on('session.measure', async ($, e, next) => {
    await redraw($).catch(() => undefined)

    return next(e)
  })

  on('session.state', async ($, e, next) => {
    isBusy = e.status === 'busy'
    await redraw($).catch(() => undefined)

    return next(e)
  })

  // The band above the prompt. On a terminal: the Claudes as a cell grid, and beside them three rows as tall as they
  // are (the fire's figure, the buttons, a short hint), the session's figures being under the prompt. Elsewhere: all of it.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, view)
    const mine = await read($, prefs)
    const scene = now.scene

    if (scene === null || mine.isHidden || e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const figures = (
      <Box flexDirection="column">
        {bandRows(scene, isTerminal, isTerminal && statusColumns !== null && e.props.bodyColumns + 5 - statusColumns >= PET_ROOM).map(row => (
          <Text wrap="truncate-end">
            {row.map(run => (
              <Text color={run.color} dimColor={run.isDim} italic={run.isItalic} weight={run.isBold ? 'bold' : undefined}>
                {run.text}
              </Text>
            ))}
          </Text>
        ))}
        <Box flexDirection="row" gap={1}>
          {options(scene.phase, scene.isAuto, scene.update).map(one => (
            <Button key={`band-${one.act}`} variant="primary" label={one.label} onPress={async () => $.ui.toast(await act($, one.act), { timeoutMs: 9000 })} />
          ))}
        </Box>
        <Text dimColor wrap={isTerminal ? 'truncate-end' : 'wrap'}>
          {hints(scene.phase, scene.isAuto, scene.update, isTerminal)}
        </Text>
      </Box>
    )

    if (!isTerminal) {
      return figures
    }

    const { Raster } = $.ui.resolve(e)
    // Three Claudes and the fire where there is room, one Claude where there is not.
    const dudes = e.props.bodyColumns >= 100 ? 3 : 1

    band = { id: e.requestId, dudes }

    // The animation runs only once a terminal has the band on screen.
    if (!isAnimating) {
      isAnimating = true
      $.clock.every(FRAME_MS, () => animate($))
    }

    return (
      // The engine keeps a blank row under the band and clips at it: a negative margin only cuts the bottom row off (tried 2026-12-16).
      <Box gap={2}>
        <Raster key="dudes"columns={rasterColumns(dudes)} rows={RASTER_ROWS} cells={cells(scene, frame, dudes)} />
        {figures}
      </Box>
    )
  })

  // The status line under the prompt (a terminal only): whatever the person's own status line command prints stays
  // at the left, and the session's figures sit at its right end, where the rows were empty. Narrow: stacked under it.
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const scene = (await read($, view)).scene

    if (scene === null || e.props.maxRows < 2) {
      return next(e)
    }

    statusColumns = e.props.columns

    const { Box, Text } = $.ui.resolve(e)
    const rows = statusRows(scene)
    const wide = Math.max(...rows.map(row => row.reduce((sum, run) => sum + [...run.text].length, 0)))
    // What is left between the person's own lines and the figures: the figures end at the row's right edge.
    const room = e.props.columns - shownWidth(e.props.text) - wide - 2
    const isBeside = room >= 2
    const mine = (
      <Box flexDirection="column">
        {rows.slice(0, isBeside ? rows.length : Math.max(0, e.props.maxRows - 2)).map(row => (
          <Text wrap="truncate-end">
            {row.map(run => (
              <Text color={run.color} dimColor={run.isDim} weight={run.isBold ? 'bold' : undefined}>
                {run.text}
              </Text>
            ))}
          </Text>
        ))}
      </Box>
    )

    // The engine's own drawing takes no sized Box above it, so a spacer beside it does the pushing.
    return (
      <Box flexDirection={isBeside ? 'row' : 'column'}>
        {await next(e)}
        {isBeside ? <Box width={room} /> : null}
        {mine}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const now = await read($, view)
    const mine = await read($, prefs)
    const buttons = (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
        {options(now.scene?.phase ?? 'none', mine.isAuto, now.scene?.update).map(one => (
          <Button key={`pane-${one.act}`} variant="primary" label={one.label} onPress={async () => $.ui.toast(await act($, one.act), { timeoutMs: 9000 })} />
        ))}
        </Box>
        <Text dimColor>{hints(now.scene?.phase ?? 'none', mine.isAuto, now.scene?.update)}</Text>
      </Box>
    )

    // A terminal draws no SVG, and before the first look there is none: words and buttons.
    if (e.surface === 'terminal' || now.svg === '') {
      return (
        <Box flexDirection="column">
          <Text>{now.alt}</Text>
          {buttons}
        </Box>
      )
    }

    const { Svg } = $.ui.resolve(e)
    const picture = <Svg source={now.svg} alt={now.alt} isInteractive />

    // Minimized, the picture alone: it is the glance.
    if (e.props.placement === 'widget') {
      return picture
    }

    return (
      <Box flexDirection="column" gap={1}>
        {picture}
        <Text>{now.alt}</Text>
        {buttons}
        <Text dimColor>
          The fire is the prompt cache. It burns down as the cache ages; every request feeds it. One star is 50,000 tokens held. Green: the next message is cheap · amber: it runs out soon · blue: cold, the next message re-reads everything at full price. The cost is the engine's estimate at list price, not a bill.
        </Text>
      </Box>
    )
  })
}
