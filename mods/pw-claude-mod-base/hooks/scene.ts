// The scene: the prompt cache as a campfire with little Claudes around it, plus the session's figures.
// Pure: no engine calls, time comes in as an argument.
//
//   Facts (what the hooks read)  ->  Scene (what is true now)  ->  an SVG (apps) or a cell grid (terminal)
//
// The SVG moves by itself. Its flame burns down through the cache's whole lifetime inside one
// picture (a CSS animation as long as the lifetime, started part-way in), so a new picture is
// only needed when the words on it change. The terminal grid is repainted frame by frame.

import type { Phase, Scene } from '../types'

const GREEN = '#3ddc84' // warm: the next message is cheap
const AMBER = '#ffb000' // cooling: it runs out soon
const RED = '#ff5d5d' // nearly full
const ICE = '#7fb4e6' // cold: the next message re-reads everything
const CYAN = '#00c8e6' // in use right now
const CLAUDE = '#d97757' // the mascot's own orange
const CHILLY = '#b9836f' // a Claude getting cold
const FROZEN = '#6d87a6' // a Claude by a dead fire
const INK = '#060b14'
const TEXT = '#cfe6f5'
const DIM = '#86a5b8'

/** What the hooks read from the engine, unrounded. */
export type Facts = {
  model: string
  /** Null until a request has said how hard it thinks. */
  effort: string | null
  contextPct: number | null
  contextTokens: number | null
  /** The window the context is measured against, in tokens: the model's, or a smaller compaction window. */
  contextLimit?: number | null
  costUsd: number | null
  /** How much of the account's seven-day usage window is used, 0 to 100; null or absent when the account reports none. */
  weekPct?: number | null
  /** Milliseconds until the cache runs out, negative once it has; null while nothing is cached. */
  cacheLeftMs: number | null
  cacheTtlMs: number
  /** What a cold message would read again; null when the engine has not said. */
  recacheTokens: number | null
  isBusy: boolean
  isAuto: boolean
  renewals: number
  /** When a button last fed the cache; null if never. */
  fedAt: number | null
  /** The installed Claude Code version, when this session runs another one. */
  update?: string | null
}

/** An hour-long cache is renewed 3 times at most, a five-minute one 12: an abandoned session stops spending. */
export const cap = (ttlMs: number) => (ttlMs >= 3_600_000 ? 3 : 12)

/** Under this much left the cache counts as cooling: a fifth of its lifetime, and at least a minute. */
export const coolingMs = (ttlMs: number) => Math.max(60_000, ttlMs * 0.2)

const QUIPS: Record<Phase | 'stuffed', readonly string[]> = {
  none: ['nobody has said anything yet', 'we brought marshmallows', 'just vibing until you type'],
  working: ['typing with all four legs', 'do not tap the glass', 'we are on it, boss', 'big thoughts, tiny arms'],
  warm: ['toasty', 'living our best cached life', 'this is fine, and for once it is', 'snacks are out, cache is warm'],
  cooling: ['uh, boss? it is getting chilly', 'somebody toss a log', 'we can see our breath', 'not to alarm you, but: the fire'],
  cold: ['brr. we live here now', 'the fire is out. send soup', 'frozen solid, still cute', 'we told you about the log'],
  stuffed: ['context is stuffed. we ate the whole thing', 'compact before we pop', 'one more file and we burst'],
}

function quip(phase: Phase, contextPct: number | null, turn: number): string {
  const list = QUIPS[phase !== 'cold' && (contextPct ?? 0) >= 85 ? 'stuffed' : phase]

  return list[turn % list.length] ?? ''
}

export function look(facts: Facts, now: number): Scene {
  const ttlSec = Math.round(facts.cacheTtlMs / 1000)
  const left = facts.cacheLeftMs
  let phase: Phase = 'none'
  let leftSec = 0
  let coldMin = 0

  if (facts.isBusy) {
    phase = 'working'
    leftSec = ttlSec
  } else if (left !== null && left <= 0) {
    phase = 'cold'
    coldMin = Math.min(999, Math.floor(-left / 60_000))
  } else if (left !== null) {
    phase = left < coolingMs(facts.cacheTtlMs) ? 'cooling' : 'warm'
    leftSec = Math.min(ttlSec, left > 120_000 ? Math.floor(left / 60_000) * 60 : Math.ceil(left / 15_000) * 15)
  }

  const contextPct = facts.contextPct === null ? null : Math.max(0, Math.min(100, Math.round(facts.contextPct)))

  return {
    phase,
    leftSec,
    coldMin,
    ttlSec,
    tokens: facts.recacheTokens ?? facts.contextTokens ?? 0,
    model: facts.model.replace(/^claude-/, '').slice(0, 18) || '--',
    effort: facts.effort ?? '--',
    contextPct,
    contextLimit: facts.contextLimit ?? null,
    costUsd: facts.costUsd === null ? null : Math.round(facts.costUsd * 100) / 100,
    weekPct: facts.weekPct == null ? null : Math.round(facts.weekPct),
    isAuto: facts.isAuto,
    logsLeft: facts.isAuto ? Math.max(0, cap(facts.cacheTtlMs) - facts.renewals) : 0,
    isFresh: (phase === 'warm' || phase === 'cooling') && facts.fedAt !== null && now - facts.fedAt < 20_000,
    // A new line every five minutes, so the words (and the picture) do not churn.
    update: facts.update ?? null,
    quip: quip(phase, contextPct, Math.floor(now / 300_000)),
  }
}

export const thousands = (count: number) => (count < 1000 ? `${count}` : `${Math.round(count / 1000)}k`)

/** The cost is the engine's estimate at list price, never the bill. */
export const costWords = (scene: Scene) => (scene.costUsd === null ? '--' : `~$${scene.costUsd.toFixed(2)}`)

export const contextWords = (scene: Scene) => (scene.contextPct === null ? '--' : `${scene.contextPct}%`)

/** "42 min", "75 s", "12 min ago". */
export function leftWords(scene: Scene): string {
  switch (scene.phase) {
    case 'none':
      return 'not lit'
    case 'working':
      return 'in use'
    case 'cold':
      return scene.coldMin < 1 ? 'just now' : `${scene.coldMin} min ago`
    default:
      return scene.leftSec > 120 ? `${scene.leftSec / 60} min` : `${scene.leftSec} s`
  }
}

/** "WARM · 42 min left": the cache in a few words. */
export function cacheWords(scene: Scene): string {
  switch (scene.phase) {
    case 'none':
      return 'NOT LIT YET'
    case 'working':
      return 'IN USE'
    case 'cold':
      return `COLD · ran out ${leftWords(scene)}`
    default:
      return `${scene.phase === 'warm' ? 'WARM' : 'COOLING'} · ${leftWords(scene)} left`
  }
}

/** A text meter: "████░░░░░░". */
export function bar(pct: number | null, width: number): string {
  const full = Math.round(((pct ?? 0) / 100) * width)

  return '█'.repeat(full) + '░'.repeat(width - full)
}

/** One run of text in the band: a value in its own colour, or a dim label. */
export type Run = { text: string; color?: string; isDim?: true; isItalic?: true; isBold?: true }

// Colour carries meaning, the same in the band as in the picture.
const PHASE_COLOR = { none: DIM, working: CYAN, warm: GREEN, cooling: AMBER, cold: ICE } as const
const EFFORT_COLOR: Record<string, string> = { low: '#8fd3a8', medium: CYAN, high: '#b48cff', xhigh: '#ff6ad5', max: '#ff6ad5' }
const GOLD = '#ffd23a'
/** Green with room to spare, amber from 60%, red from 85%. */
const pctColor = (pct: number | null | undefined) => ((pct ?? 0) >= 85 ? RED : (pct ?? 0) >= 60 ? AMBER : GREEN)
const fullColor = (scene: Scene) => pctColor(scene.contextPct)
// One small sign a figure, in the figure's own colour. The cache's sign is a triangle: filled while warm, hollow while cooling.
const CACHE_SIGN = { none: '○', working: '◉', warm: '▲', cooling: '△', cold: '✻' } as const

const MONEY = '#6fcf7c' // money is green
// A meter that fills toward a limit runs cool to hot: each cell has its own colour, so the bar's far end shows the heat.
const HEAT = ['#3ddc84', '#62df78', '#8fe36a', '#c0e458', '#f0df4a', '#ffc53d', '#ffa23a', '#ff7f3f', '#ff5d4d', '#ff3b5c'] as const
const heatCells = (pct: number | null | undefined) => Math.max(0, Math.min(HEAT.length, Math.round(((pct ?? 0) / 100) * HEAT.length)))
/** The colour a meter has reached: its last lit cell's, and the coolest while none is lit. */
export const heatAt = (pct: number | null | undefined) => HEAT[Math.max(0, heatCells(pct) - 1)] ?? HEAT[0]
/** A ten-cell meter as runs: each lit cell in its own heat colour, the rest dim. */
export function heatBar(pct: number | null | undefined): Run[] {
  const lit = heatCells(pct)

  return [...HEAT.slice(0, lit).map(color => ({ text: '█', color }) as Run), ...(lit < HEAT.length ? [{ text: '░'.repeat(HEAT.length - lit), isDim: true } as Run] : [])]
}

// Each figure as coloured runs: a sign, a dim label, the value. The band and the status line share them.
function figures(scene: Scene) {
  const effortColor = EFFORT_COLOR[scene.effort] ?? CYAN
  // Absent in a scene an older version stored.
  const week = scene.weekPct ?? null
  const phaseColor = PHASE_COLOR[scene.phase]
  const runs = (...list: Run[]) => list

  return {
    dot: { text: ' · ', isDim: true } as Run,
    model: runs({ text: '◆ ', color: CLAUDE }, { text: scene.model, color: CLAUDE, isBold: true }),
    effort: runs({ text: '✦ ', color: effortColor }, { text: 'thinking ', isDim: true }, { text: scene.effort, color: effortColor }),
    quip: runs({ text: `“${scene.quip}”`, isDim: true, isItalic: true }),
    context: runs({ text: '▦ ', color: heatAt(scene.contextPct) }, { text: 'context ', isDim: true }, ...heatBar(scene.contextPct), { text: ` ${contextWords(scene)}`, color: heatAt(scene.contextPct) }, ...(scene.contextLimit ? [{ text: ` of ${scene.contextLimit >= 1_000_000 ? `${Math.round(scene.contextLimit / 100_000) / 10}M` : thousands(scene.contextLimit)}`, isDim: true } as Run] : [])),
    week: runs({ text: '◷ ', color: heatAt(week) }, { text: 'week ', isDim: true }, ...(week === null ? [{ text: '--', isDim: true } as Run] : [...heatBar(week), { text: ` ${week}%`, color: heatAt(week) }])),
    cache: runs({ text: `${CACHE_SIGN[scene.phase]} `, color: phaseColor }, { text: 'cache ', isDim: true }, { text: cacheWords(scene), color: phaseColor, isBold: true }),
    // The sign is the currency, so the figure does not say it twice.
    cost: runs({ text: '$ ', color: MONEY }, { text: 'cost ', isDim: true }, { text: costWords(scene).replace('$', ''), color: MONEY }),
  }
}

/**
 * The band's lines of figures as coloured runs. Where the status line under the prompt carries the session's
 * figures (a terminal), the band keeps one line: the fire's own figure and what the Claudes say about it.
 * Elsewhere it carries all of them, in three lines. The sheet draws the same runs.
 */
export function bandRows(scene: Scene, hasStatusLine = false, hasPet = false): Run[][] {
  const f = figures(scene)

  return hasStatusLine
    ? // A pet beside the prompt speaks in a bubble that floats over the band's right end: it has the voice, so the quip steps aside.
      [hasPet ? f.cache : [...f.cache, f.dot, ...f.quip]]
    : [
        [...f.model, f.dot, ...f.effort, f.dot, ...f.quip],
        [...f.context, f.dot, ...f.week],
        [...f.cache, f.dot, ...f.cost],
      ]
}

/** The widest line of a status line command's output, in cells: its colour codes and link codes take no room. */
export const shownWidth = (text: string | null) =>
  Math.max(0, ...(text ?? '').split('\n').map(line => [...line.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;:]*[A-Za-z]/g, '')].length))

/** The session's figures for the status line under the prompt: two lines, drawn at its right end. */
export function statusRows(scene: Scene): Run[][] {
  const f = figures(scene)

  return [
    [...f.model, f.dot, ...f.effort, f.dot, ...f.cost],
    [...f.context, f.dot, ...f.week],
  ]
}

export type Act = 'feed' | 'auto' | 'compact' | 'eli5' | 'wrapup' | 'update'

/** What the two buttons that talk to Claude send, as the person's own message. */
export const PROMPTS = {
  eli5: 'ELI5 your last answer. Plain English, one idea at a time, and say what any jargon means.',
  wrapup: [
    'Close out this session.',
    '- Save only what would change what you do next time: 3 items at most, and "nothing" is a fine answer.',
    '- If a mistake happened twice, propose an automatic guard, not a note.',
    '- Fix or delete any saved note this session proved wrong.',
    '- Update CLAUDE.md only if a rule or a command changed.',
    '- If work is unfinished, write down the next step.',
    'Finish with an awesome little animated Claude guy summary.',
  ].join('\n'),
} as const

/** The buttons that fit the moment, the one to reach for first. */
export function options(phase: Phase, isAuto: boolean, update: string | null = null): { act: Act; label: string; hint: string; short: string }[] {
  const auto = {
    act: 'auto' as const,
    label: isAuto ? '↻ Auto: on' : '↻ Auto: off',
    hint: isAuto ? 'stop renewing it for me' : 'renew it for me, a few times',
    // The maintainer's call: the Auto button says enough by itself, so the short line leaves it out.
    short: '',
  }
  const compact = 'summarize the chat to shrink it'
  const talk = [
    { act: 'eli5' as const, label: '? ELI5', hint: 'explain the last answer simply', short: 'explain simply' },
    { act: 'wrapup' as const, label: '✓ Wrap up', hint: 'save what matters and close out', short: 'save and close' },
    ...(update === null ? [] : [{ act: 'update' as const, label: `⇧ Update to ${update}`, hint: 'restart this chat on the new version and reopen it', short: 'restart on it' }]),
  ]

  switch (phase) {
    case 'cold':
      return [{ act: 'compact', label: '▼ Compact first', hint: compact, short: 'shrink chat' }, { act: 'feed', label: '+ Relight', hint: 'rewrite the cache now, at full price', short: 'relight, full price' }, auto, ...talk]
    case 'warm':
    case 'cooling':
      return [{ act: 'feed', label: '+ Keep warm', hint: 'renew the cache now, small cost', short: 'renew now' }, auto, { act: 'compact', label: '▼ Compact', hint: compact, short: 'shrink chat' }, ...talk]
    default:
      return [auto]
  }
}

/** What each button on show will do, said before it is pressed. Each hint leads with its button's icon. */
export const hints = (phase: Phase, isAuto: boolean, update: string | null = null, isShort = false) =>
  options(phase, isAuto, update)
    .filter(one => !isShort || one.short !== '')
    // Short: a few words a button, so the line fits one row beside the Claudes.
    .map(one => `${one.label.slice(0, 1)} ${isShort ? one.short : one.hint}`)
    .join(' · ')

/** The scene in one or two sentences, for a reader who cannot see the picture. */
export function describe(scene: Scene): string {
  const size = `${thousands(scene.tokens)} tokens`
  const figures = `Model ${scene.model}, thinking ${scene.effort}, context ${contextWords(scene)}, estimated cost ${costWords(scene)}.`
  const cache = {
    none: 'No cache yet: nothing has been sent in this conversation.',
    working: 'The cache is in use: a turn is running.',
    cold: `The cache went cold ${leftWords(scene)}. Your next message re-reads ${size} at full price.`,
    cooling: `The cache is cooling: ${leftWords(scene)} left. After that a message re-reads ${size} at full price.`,
    warm: `The cache is warm: ${leftWords(scene)} left, ${size} held.`,
  }[scene.phase]

  return `${cache} ${figures}`
}

const MOOD = { none: 'idle', working: 'working', warm: 'idle', cooling: 'shiver', cold: 'frozen' } as const
const moodOf = (scene: Scene) => (scene.phase === 'warm' && scene.isFresh ? 'cheer' : MOOD[scene.phase])

// ---------------------------------------------------------------- the picture, for the apps

const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The Claude Code mascot as its terminal logo draws it: 18 units wide, 10 tall.
const guy = (x: number, y: number, k: number, color: string, cls: string, delay = 0) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><g class="guy ${cls}" style="--d:${delay}s" fill="${color}">` +
  '<g class="body"><rect x="3" y="0" width="12" height="8"/>' +
  '<rect class="armL" x="1" y="4" width="2" height="2"/><rect class="armR" x="15" y="4" width="2" height="2"/>' +
  '<g class="legA"><rect x="4" y="8" width="1" height="2"/><rect x="11" y="8" width="1" height="2"/></g>' +
  '<g class="legB"><rect x="6" y="8" width="1" height="2"/><rect x="13" y="8" width="1" height="2"/></g>' +
  `<g class="eyes" fill="${INK}"><rect x="5" y="2" width="1" height="2"/><rect x="12" y="2" width="1" height="2"/></g>` +
  '</g></g></g>'

// One flame, built from the ground up in 4-pixel rows: [how far left of centre it starts, how wide].
const flame = (rows: readonly (readonly [number, number])[], color: string) =>
  rows.map(([dx, wide], i) => `<rect x="${180 + dx * 4}" y="${100 - i * 4}" width="${wide * 4}" height="4" fill="${color}"/>`).join('')

const OUTER_A = [[-4, 8], [-4, 8], [-3, 7], [-3, 6], [-2, 5], [-2, 3], [-1, 2], [-1, 1]] as const
const OUTER_B = [[-4, 8], [-4, 8], [-4, 7], [-3, 6], [-3, 5], [-1, 3], [-1, 2], [0, 1]] as const
const INNER_A = [[-2, 4], [-2, 4], [-2, 3], [-1, 2], [-1, 1]] as const
const INNER_B = [[-2, 4], [-2, 4], [-1, 3], [-1, 2], [0, 1]] as const

// The same 12 places every time, so the sky does not jump: one star for every 50,000 tokens held.
const STARS = [[40, 48], [318, 44], [136, 40], [250, 54], [82, 62], [286, 72], [206, 42], [24, 76], [336, 84], [112, 74], [160, 58], [232, 76]] as const

const chip = (x: number, y: number, label: string, value: string, color: string, isLit: boolean) =>
  `<g opacity="${isLit ? 1 : 0.6}"><rect x="${x}" y="${y}" width="82" height="30" rx="5" fill="${color}" fill-opacity="${isLit ? 0.14 : 0.05}" stroke="${color}" stroke-opacity="${isLit ? 0.9 : 0.35}"/>` +
  `<text x="${x + 41}" y="${y + 14}" text-anchor="middle" font-size="${Math.min(11.5, 126 / value.length).toFixed(1)}" font-weight="700" fill="${isLit ? color : TEXT}">${esc(value)}</text>` +
  `<text x="${x + 41}" y="${y + 25}" text-anchor="middle" font-size="7.5" letter-spacing="1" fill="${DIM}">${label}</text></g>`

const STYLE = `<style>
text{font-family:ui-monospace,Consolas,Menlo,monospace}
.guy .body,.guy .legA,.guy .legB,.guy .armL,.guy .armR{animation-timing-function:steps(1)!important}
.idle .body{animation:lift 2.4s infinite;animation-delay:var(--d)}
.working .body{animation:lift .8s infinite;animation-delay:var(--d)}
.working .legA{animation:lift .4s infinite}
.working .legB{animation:lift .4s infinite -.2s}
.working .armL{animation:lift .3s infinite}
.working .armR{animation:lift .3s infinite -.15s}
.cheer .body{animation:hop .6s 3,lift 2.4s 1.8s infinite}
.cheer .armL,.cheer .armR{animation:wave .3s 6}
.shiver .body{animation:shake .16s infinite;animation-delay:var(--d)}
.frozen .body{animation:shake .11s infinite;animation-delay:var(--d)}
.eyes{transform-box:fill-box;transform-origin:center;animation:blink 4.2s steps(1) infinite;animation-delay:var(--d)}
.frozen .eyes{animation:none;transform:scaleY(.4)}
.fa{animation:flick .44s steps(1) infinite}
.fb{animation:flick .44s steps(1) infinite -.22s}
.fire{transform-origin:180px 104px}
.glow{transform-origin:180px 96px}
.spark{animation:rise 2.6s linear infinite}
.burst{animation:rise .9s ease-out 1 both}
.star{animation:twinkle 3.4s ease-in-out infinite}
.ember{animation:twinkle 1.8s ease-in-out infinite}
.smoke{animation:smoke 5s linear infinite}
.puff{animation:breath 2.2s ease-out infinite}
.toss{offset-path:path('M278 96 Q 236 36 186 98');animation:toss .8s ease-in 1 both}
@keyframes lift{50%{transform:translateY(-1px)}}
@keyframes hop{0%,60%,100%{transform:translateY(0)}20%,40%{transform:translateY(-3px)}}
@keyframes wave{50%{transform:translateY(-2px)}}
@keyframes shake{50%{transform:translateX(.34px)}}
@keyframes blink{0%,91%,100%{transform:scaleY(1)}93%,97%{transform:scaleY(.15)}}
@keyframes flick{0%,49%{opacity:1}50%,100%{opacity:0}}
@keyframes burn{0%{transform:scale(1)}80%{transform:scale(.5)}100%{transform:scale(.14)}}
@keyframes fade{0%{opacity:.5}80%{opacity:.22}100%{opacity:.05}}
@keyframes rise{0%{transform:translate(0,0);opacity:0}12%{opacity:1}100%{transform:translate(var(--x),var(--y));opacity:0}}
@keyframes twinkle{50%{opacity:.25}}
@keyframes smoke{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:.4}100%{transform:translate(10px,-46px) scale(1.7);opacity:0}}
@keyframes breath{0%{transform:translate(0,0);opacity:0}15%{opacity:.7}100%{transform:translate(7px,-7px);opacity:0}}
@keyframes toss{0%{offset-distance:0%;opacity:1}95%{opacity:1}100%{offset-distance:100%;opacity:0}}
</style>`

/** The whole scene as one SVG, 360 by 190. The same Scene always gives the same string. */
export function drawScene(scene: Scene): string {
  const { phase } = scene
  const isLit = phase === 'warm' || phase === 'cooling' || phase === 'working'
  // The flame plays the cache's whole lifetime: started as far in as the cache is old.
  const elapsed = phase === 'working' ? 0 : scene.ttlSec - scene.leftSec
  const life = phase === 'working' ? 'animation:none' : `animation:burn ${scene.ttlSec}s linear ${-elapsed}s both`
  const dim = phase === 'working' ? 'opacity:.5' : `animation:fade ${scene.ttlSec}s linear ${-elapsed}s both`
  const mood = moodOf(scene)
  const skin = { none: CLAUDE, working: CLAUDE, warm: CLAUDE, cooling: CHILLY, cold: FROZEN }[phase]
  const stateColor = PHASE_COLOR[phase]

  const stars = STARS.slice(0, Math.min(STARS.length, Math.floor(scene.tokens / 50_000)))
    .map(([x, y], i) => `<rect class="star" style="animation-delay:-${(i * 0.7).toFixed(1)}s" x="${x}" y="${y}" width="2" height="2" fill="${TEXT}"/>`)
    .join('')

  let fire = ''

  if (isLit) {
    const sparks = ([[-6, -8, 0], [5, -12, 0.9], [-2, 4, 1.7], [8, -2, 2.2]] as const)
      .map(([x, dx, wait]) => `<rect class="spark" style="--x:${dx}px;--y:-44px;animation-delay:-${wait}s" x="${180 + x}" y="78" width="2" height="2" fill="#ffd23a"/>`)
      .join('')

    fire =
      `<circle class="glow" cx="180" cy="96" r="50" fill="url(#glow)" style="${dim}"/>` +
      `<g class="fire" style="${life}"><g class="fa">${flame(OUTER_A, '#ff7a1a')}${flame(INNER_A, '#ffd23a')}</g>` +
      `<g class="fb">${flame(OUTER_B, '#ff7a1a')}${flame(INNER_B, '#ffd23a')}</g>${sparks}</g>`

    if (scene.isFresh) {
      // The fire was just fed: a log flies in, and a burst of sparks answers it.
      const burst = ([[-22, -40], [-12, -52], [-4, -60], [6, -56], [15, -46], [24, -36], [-30, -26], [31, -24]] as const)
        .map(([dx, dy], i) => `<rect class="burst" style="--x:${dx}px;--y:${dy}px;animation-delay:${(0.75 + i * 0.04).toFixed(2)}s" x="179" y="88" width="3" height="3" fill="${i % 2 === 0 ? '#ffd23a' : '#ff9d4d'}"/>`)
        .join('')

      fire += `<rect class="toss" x="-6" y="-2" width="12" height="4" rx="1" fill="#8a5a33"/>${burst}`
    }
  } else if (phase === 'cold') {
    fire =
      ([[172, 100, 0], [182, 98, 0.6], [190, 101, 1.1]] as const).map(([x, y, wait]) => `<rect class="ember" style="animation-delay:-${wait}s" x="${x}" y="${y}" width="3" height="3" fill="#b3402a" opacity=".7"/>`).join('') +
      ([[178, 90, 0], [183, 90, 1.7], [180, 90, 3.4]] as const).map(([x, y, wait]) => `<rect class="smoke" style="animation-delay:-${wait}s;transform-origin:${x}px ${y}px" x="${x}" y="${y}" width="4" height="4" fill="#8793a3" opacity="0"/>`).join('')
  }

  const breath =
    phase === 'cold' || phase === 'cooling'
      ? ([[150, 82, 0], [206, 82, 1.1]] as const).map(([x, y, wait]) => `<rect class="puff" style="animation-delay:-${wait}s" x="${x}" y="${y}" width="2" height="2" fill="${TEXT}" opacity="0"/>`).join('')
      : ''
  // The log pile: one log for each renewal auto feed will still do by itself.
  const pile = Array.from({ length: scene.logsLeft }, (_, i) => `<rect x="${300 + Math.floor(i / 4) * 16}" y="${102 - (i % 4) * 5}" width="14" height="4" rx="1" fill="${i % 2 === 0 ? '#8a5a33' : '#74492a'}"/>`).join('')
  const next = phase === 'cold' ? 'full price' : phase === 'none' ? '--' : 'cheap'

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 190" width="360" height="190">${STYLE}` +
    '<defs><radialGradient id="glow"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".9"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient></defs>' +
    `<rect x=".5" y=".5" width="359" height="189" rx="9" fill="${INK}" stroke="#12324a"/>` +
    `<text x="14" y="16" font-size="8.5" letter-spacing="2.5" fill="${CLAUDE}" fill-opacity=".9">PW BASE</text>` +
    `<text x="346" y="16" text-anchor="end" font-size="8.5" fill="${stateColor}">${cacheWords(scene)}</text>` +
    `<text x="180" y="32" text-anchor="middle" font-size="9" font-style="italic" fill="${TEXT}">“${esc(scene.quip)}”</text>` +
    stars +
    // The ground, then the logs the fire sits on.
    '<path d="M14 106.5H346" stroke="#12324a"/>' +
    `<rect x="164" y="101" width="32" height="5" rx="1" fill="${isLit ? '#74492a' : '#3a3033'}"/><rect x="170" y="98" width="20" height="4" rx="1" fill="${isLit ? '#8a5a33' : '#2e2a30'}"/>` +
    fire +
    guy(104, 76, 3, skin, mood) +
    guy(206, 76, 3, skin, mood, -0.9) +
    guy(262, 86, 2, skin, mood === 'cheer' ? 'idle' : mood, -1.6) +
    breath +
    pile +
    chip(8, 120, phase === 'cold' ? 'RAN OUT' : 'CACHE LEFT', leftWords(scene), stateColor, phase !== 'none') +
    chip(96, 120, 'TOKENS HELD', thousands(scene.tokens), CYAN, scene.tokens > 0) +
    chip(184, 120, 'NEXT MESSAGE', next, phase === 'cold' ? ICE : GREEN, phase !== 'none') +
    chip(272, 120, 'AUTO LOGS LEFT', scene.isAuto ? String(scene.logsLeft) : 'off', AMBER, scene.isAuto) +
    chip(8, 154, 'MODEL', scene.model, CLAUDE, true) +
    chip(96, 154, 'THINKING', scene.effort, EFFORT_COLOR[scene.effort] ?? CYAN, scene.effort !== '--') +
    chip(184, 154, 'CONTEXT', contextWords(scene), fullColor(scene), scene.contextPct !== null) +
    chip(272, 154, 'COST (EST.)', costWords(scene), GOLD, scene.costUsd !== null) +
    '</svg>'
  )
}

// ---------------------------------------------------------------- the cell grid, for the terminal

// A terminal cell is about twice as tall as it is wide, so half a cell is one square pixel:
// the grid is 3 rows of cells, 6 pixels tall. A mini Claude is 9 pixels wide and 5 tall.
// Each of the three Claudes has its own act for every state of the cache.
export const RASTER_ROWS = 3
export const rasterColumns = (dudes: number) => (dudes >= 3 ? 44 : 12)

const OFF = -1
const DEFAULT = 0x01000000 // the terminal's own colour
const SKIN = { none: 0xd97757, working: 0xd97757, warm: 0xd97757, cooling: 0xb9836f, cold: 0x6d87a6 } as const
const EYE = 0x060b14
const WHITE = 0xe8f4ff
const YELLOW = 0xffd23a
const ORANGE = 0xff7a1a
const LOG = 0x8a5a33

type Canvas = { px: Int32Array; cols: number }

// One pixel; anything off the canvas is dropped, so an act never has to mind the edge.
function dot(c: Canvas, x: number, y: number, color: number) {
  if (x >= 0 && x < c.cols && y >= 0 && y < RASTER_ROWS * 2) {
    c.px[y * c.cols + x] = color
  }
}

type Arm = 'up' | 'out' | 'down'
type Pose = {
  /** One pixel off the ground: a hop. */
  isUp?: boolean
  armL?: Arm
  armR?: Arm
  /** `a` and `b` are the two halves of a step. */
  legs?: 'stand' | 'a' | 'b'
  /** Which way the eyes look (-1 left, 0, 1 right), or shut. */
  eyes?: number | 'shut'
  /** A cap of this colour on the head: snow. */
  cap?: number
}
const ARM_ROW = { up: 1, out: 2, down: 3 } as const

function dude(c: Canvas, x: number, color: number, pose: Pose = {}) {
  const y = pose.isUp ? 0 : 1

  for (let r = 0; r < 4; r += 1) {
    for (let i = 1; i < 8; i += 1) {
      dot(c, x + i, y + r, r === 0 && pose.cap !== undefined ? pose.cap : color)
    }
  }

  dot(c, x, y + ARM_ROW[pose.armL ?? 'out'], color)
  dot(c, x + 8, y + ARM_ROW[pose.armR ?? 'out'], color)

  for (const leg of pose.legs === 'a' ? [1, 5] : pose.legs === 'b' ? [3, 7] : [1, 3, 5, 7]) {
    dot(c, x + leg, y + 4, color)
  }

  // A shut eye is a darker patch of skin, so the face never goes blank.
  const shift = pose.eyes === 'shut' ? 0 : (pose.eyes ?? 0)
  const eye = pose.eyes === 'shut' ? (color >> 1) & 0x7f7f7f : EYE

  dot(c, x + 2 + shift, y + 1, eye)
  dot(c, x + 6 + shift, y + 1, eye)
}

// The fire: logs on the ground, and a flame as tall as the cache has life left (0 to 5 pixels).
function campfire(c: Canvas, x0: number, height: number, t: number, hasEmber: boolean) {
  for (let i = 0; i < 5; i += 1) {
    dot(c, x0 + i, 5, height > 0 ? LOG : 0x3a3033)
  }

  if (height === 0) {
    // One ember that comes and goes.
    if (hasEmber && t % 6 < 3) {
      dot(c, x0 + 2, 4, 0xb3402a)
    }

    return
  }

  const WIDE = [3, 3, 2, 1, 1]

  for (let i = 0; i < Math.min(height, 5); i += 1) {
    const wide = WIDE[i] ?? 1
    // The upper rows lean left and right: the flicker.
    const lean = wide === 3 ? 0 : wide === 2 ? (t + i) % 2 : (t + i) % 3

    for (let w = 0; w < wide; w += 1) {
      dot(c, x0 + 1 + lean + w, 4 - i, wide === 3 && w === 1 && i < height - 1 ? YELLOW : ORANGE)
    }
  }
}

// Where each one stands. The third has room to walk.
const A = 1
const FIRE = 12
const B = 19
const C = 31
// A walk there and back over four pixels, one step every two ticks.
const pace = (beat: number) => ((beat % 8) < 5 ? beat % 8 : 8 - (beat % 8))

// One tick of the show: who does what, for the state the cache is in.
function stage(c: Canvas, scene: Scene, t: number, isWide: boolean) {
  const skin = SKIN[scene.phase]
  const mood = moodOf(scene)
  const beat = Math.floor(t / 2)
  const isEven = t % 2 === 0
  // Each blinks on its own clock.
  const eyes = (seed: number, look = 0): Pose['eyes'] => ((t + seed) % 23 === 0 ? 'shut' : look)
  const isLit = scene.phase === 'warm' || scene.phase === 'cooling'
  let flame = scene.phase === 'working' ? 5 : isLit ? Math.max(1, Math.ceil((5 * scene.leftSec) / scene.ttlSec)) : 0

  if (mood === 'cheer') {
    // The fire was just fed: a wave goes down the line, and sparks fly.
    ;[A, B, C].forEach((x, i) => {
      const isUp = (((t - i * 2) % 8) + 8) % 8 < 3

      if (i === 0 || isWide) {
        dude(c, x, skin, { isUp, armL: isUp ? 'up' : 'out', armR: isUp ? 'up' : 'out', eyes: isUp ? 'shut' : eyes(i * 7) })
      }
    })

    if (isWide) {
      dot(c, FIRE + 1 - (t % 5), 3 - (t % 5), YELLOW)
      dot(c, FIRE + 3 + (t % 5), 3 - (t % 5), YELLOW)
    }
  } else if (mood === 'working') {
    // One runs flat out, with sweat.
    dude(c, A, skin, { isUp: isEven, legs: isEven ? 'a' : 'b', armL: isEven ? 'up' : 'down', armR: isEven ? 'down' : 'up', eyes: eyes(0, 1) })

    if (t % 4 === 1) {
      dot(c, A - 1, 1, 0x7fd4ff)
    }

    if (isWide) {
      // One thinks: dot, dot, dot, idea, hop.
      const q = beat % 8

      dude(c, B, skin, { isUp: q === 7, armL: q === 7 ? 'up' : 'out', armR: q === 7 ? 'up' : 'out', eyes: eyes(7) })

      for (let n = 0; n < 3 && q < 7; n += 1) {
        if (q > n * 2) {
          dot(c, B + 2 + n * 2, 0, q === 6 ? YELLOW : WHITE)
        }
      }

      // One hauls logs to the fire and walks back for more.
      const p = beat % 8
      const x = C - 1 + pace(beat)

      dude(c, x, skin, { legs: beat % 2 === 0 ? 'a' : 'b', eyes: eyes(13, p < 4 ? 1 : -1) })

      if (p >= 4) {
        for (let i = 2; i < 7; i += 1) {
          dot(c, x + i, 0, LOG)
        }
      }

      // Sparks up both sides of a roaring fire.
      dot(c, FIRE - 1, 4 - (t % 5), YELLOW)
      dot(c, FIRE + 5, 4 - ((t + 2) % 5), YELLOW)
    }
  } else if (mood === 'shiver') {
    // One hugs itself and shivers, breath showing.
    dude(c, A + (t % 2), skin, { armL: 'down', armR: 'down', eyes: eyes(0, 1) })

    if (t % 8 < 3) {
      dot(c, A + 10 + (t % 8), t % 8 > 1 ? 1 : 2, WHITE)
    }

    if (isWide) {
      // One leans in and blows on the embers, and the flame jumps when the puff lands.
      const k = t % 6

      dude(c, B - (k < 2 ? 1 : 0), skin, { armR: 'down', eyes: eyes(7, -1) })

      if (k >= 1 && k <= 3) {
        dot(c, B - 1 - k, 3, 0xaab8c4)
      }

      flame += k === 4 ? 1 : 0

      // One paces, worried.
      const x = C - 1 + pace(beat)

      dude(c, x, skin, { legs: beat % 2 === 0 ? 'a' : 'b', eyes: eyes(13, -1) })

      if (t % 6 < 3) {
        dot(c, x + 4, 0, 0xffb000)
      }
    }
  } else if (mood === 'frozen') {
    // One is frozen stiff under a cap of snow.
    dude(c, A, skin, { cap: WHITE, armL: 'down', armR: 'down' })

    if (isWide) {
      // One shakes so hard its eyes rattle.
      dude(c, B + (t % 2), skin, { cap: WHITE, armL: 'down', armR: 'down', eyes: t % 4 < 2 ? 'shut' : 0 })

      // One does jumping jacks to keep warm.
      const isJack = beat % 2 === 0

      dude(c, C, skin, { isUp: isJack, armL: isJack ? 'up' : 'down', armR: isJack ? 'up' : 'down', legs: isJack ? 'a' : 'stand', eyes: eyes(13) })

      // The last smoke off a dead fire.
      if (beat % 5 < 4) {
        dot(c, FIRE + 2 + (beat % 2), 3 - (beat % 5), 0x8793a3)
      }
    }

    // Snow, falling at two speeds, behind everything.
    for (let n = 0; n < (isWide ? 6 : 2); n += 1) {
      const x = (n * 8 + 3 + ((Math.floor(t / 4) + n) % 2)) % c.cols
      const y = Math.floor((t + n * 4) / (1 + (n % 2))) % 8

      if (y < RASTER_ROWS * 2 && c.px[y * c.cols + x] === OFF) {
        dot(c, x, y, WHITE)
      }
    }
  } else if (scene.phase === 'none') {
    // Nothing has happened yet. One is asleep, and its z's drift up.
    dude(c, A, skin, { armL: 'down', armR: 'down', eyes: 'shut', isUp: t % 16 >= 14 })

    if (Math.floor(t / 3) % 4 < 3) {
      dot(c, A + 9 + (Math.floor(t / 3) % 4), 2 - (Math.floor(t / 3) % 4), WHITE)
    }

    if (isWide) {
      // One waves at you. One looks about.
      dude(c, B, skin, { armR: beat % 2 === 0 ? 'up' : 'out', eyes: eyes(7), isUp: t % 30 < 2 })
      dude(c, C, skin, { eyes: eyes(13, [-1, 0, 1, 0][Math.floor(t / 6) % 4]) })
    }
  } else {
    // Warm. One roasts a marshmallow until it is brown, then eats it.
    const m = t % 40

    if (m < 34) {
      dude(c, A, skin, { eyes: eyes(0, 1), isUp: t % 16 >= 14 })
      dot(c, A + 9, 3, LOG)
      dot(c, A + 10, 3, m < 20 ? WHITE : m < 30 ? 0xd9b38c : 0x6b4226)
    } else {
      dude(c, A, skin, { armR: 'up', isUp: isEven, eyes: isEven ? 'shut' : 1 })
    }

    if (isWide) {
      // One dances: step left, step right, an arm up each way.
      const d = beat % 4

      dude(c, B + (d === 1 ? 1 : d === 3 ? -1 : 0), skin, {
        armL: d === 1 ? 'up' : 'out',
        armR: d === 3 ? 'up' : 'out',
        isUp: d % 2 === 1 && isEven,
        legs: d === 1 ? 'a' : d === 3 ? 'b' : 'stand',
        eyes: eyes(7),
      })

      // One juggles two sparks, and watches them go.
      const k = t % 6
      const PATH = [[0, 1], [2, 0], [4, 0], [6, 0], [8, 1]] as const

      dude(c, C, skin, { armL: k === 0 || k === 3 ? 'up' : 'out', armR: k === 1 || k === 4 ? 'up' : 'out', eyes: eyes(13, k < 2 ? -1 : k > 3 ? 1 : 0) })

      for (const [ball, color] of [[k, YELLOW], [(k + 3) % 6, 0x00c8e6]] as const) {
        const at = PATH[ball]

        if (at !== undefined) {
          dot(c, C + at[0], at[1], color)
        }
      }
    }
  }

  if (isWide) {
    campfire(c, FIRE, flame, t, scene.phase === 'cold')
  }
}

/**
 * The terminal's picture at tick `t`, encoded as a Raster's `cells`: three little Claudes and the
 * fire (or one Claude where the band is narrow). Each cell packs two pixels with a half block.
 */
export function cells(scene: Scene, t: number, dudes: number): string {
  const cols = rasterColumns(dudes)
  const px = new Int32Array(cols * RASTER_ROWS * 2).fill(OFF)

  stage({ px, cols }, scene, t, dudes >= 3)

  const words = new Uint32Array(cols * RASTER_ROWS * 3)

  for (let i = 0; i < cols * RASTER_ROWS; i += 1) {
    const top = px[Math.floor(i / cols) * 2 * cols + (i % cols)] ?? OFF
    const bottom = px[(Math.floor(i / cols) * 2 + 1) * cols + (i % cols)] ?? OFF

    // Upper half block: foreground on top, background below. A pixel that is off takes the
    // terminal's own colour, so there is no black box on a terminal that is not black.
    words.set(top === OFF && bottom === OFF ? [0x20, DEFAULT, DEFAULT] : top === OFF ? [0x2584, bottom, DEFAULT] : [0x2580, top, bottom === OFF ? DEFAULT : bottom], i * 3)
  }

  // `toBase64` is there at run time; the es2023 typings do not know it yet.
  return (new Uint8Array(words.buffer) as unknown as { toBase64(): string }).toBase64()
}
