export type Phase = 'none' | 'working' | 'warm' | 'cooling' | 'cold'

/** What is true now, rounded to what the words show, so the same words give the same picture. */
export type Scene = {
  phase: Phase
  /** Seconds of cache left: whole minutes, or 15 s steps under 2 minutes. */
  leftSec: number
  /** Whole minutes since the cache ran out. */
  coldMin: number
  ttlSec: number
  /** Tokens a cold message would read again at full price. */
  tokens: number
  model: string
  /** The thinking level of the last request; '--' before the first. */
  effort: string
  /** How full the context window is, 0 to 100; null before the first reply. */
  contextPct: number | null
  /** The window that percentage is of, in tokens; null or absent when unknown. */
  contextLimit?: number | null
  /** The session's estimated cost in US dollars; null where the host keeps none. */
  costUsd: number | null
  /** How much of the account's seven-day usage window is used, 0 to 100; null when it reports none, absent in a scene an older version stored. */
  weekPct?: number | null
  isAuto: boolean
  /** Renewals auto feed will still do by itself. */
  logsLeft: number
  /** The cache was fed by a button in the last 20 seconds. */
  isFresh: boolean
  /** The installed Claude Code version when this session runs another one; null when they match. */
  update: string | null
  /** What the little Claudes have to say about it. */
  quip: string
}

/** What the person chose. */
export type Prefs = {
  /** On: the mod renews the cache by itself just before it runs out, a few times. */
  isAuto: boolean
  /** Renewals auto feed did since the person last sent a message. */
  renewals: number
  /** On: no band above the prompt. */
  isHidden: boolean
  /** The apps' widget was opened once this session; absent in a value an older version stored. */
  hasOpened?: boolean
}

/** What is on screen now. `key` is the scene as text: a new picture is stored only when it differs. */
export type View = {
  key: string
  scene: Scene | null
  svg: string
  alt: string
}

declare module 'claude-code' {
  interface PluginState {
    'pw-claude-mod-base': { prefs: Prefs; view: View }
  }
}
