// Pure: which theme comes next, what to call it, and what the flip file holds. No `$` here, so the tests import it directly.
import type { Browse } from '../types'

/** The one theme file `/themes` repaints. The person picks it in `/theme` once; after that the mod rewrites it. */
export const FLIP = 'pw-flip'
const SHOWING = 'PW Flip: '

/** `custom:pw-rainy-arcade` reads as `PW Rainy Arcade`, `dark-daltonized` as `Dark Daltonized`. */
export function label(value: string): string {
  return value
    .slice(value.lastIndexOf(':') + 1)
    .split(/[-_ ]+/)
    .filter(word => word !== '')
    .map(word => (word === 'pw' ? 'PW' : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')
}

/**
 * The whole list to flip through: Claude Code's own themes, then the ones in the themes folder.
 * Left out: `auto` (it is a rule, not a set of colours) and the flip file itself.
 */
export function everyTheme(builtIn: readonly string[], themeFiles: readonly string[]): string[] {
  const custom = themeFiles
    .filter(name => name.endsWith('.json') && name !== `${FLIP}.json`)
    .map(name => `custom:${name.slice(0, -'.json'.length)}`)
    .sort()

  return [...new Set([...builtIn.filter(one => one !== 'auto' && !one.startsWith('custom:')), ...custom])]
}

/**
 * What the flip file must hold to look like `value`. A theme file is a built-in to start from plus the
 * colours it changes, so one of Claude Code's own themes is that theme with nothing changed.
 * `source` is the text of a custom theme's own file; null for a built-in.
 */
export function flipFile(value: string, source: string | null): string {
  const from = source === null ? {} : (JSON.parse(source) as { base?: string; overrides?: Record<string, string> })

  return `${JSON.stringify({ name: SHOWING + label(value), base: from.base ?? (source === null ? value : 'dark'), overrides: from.overrides ?? {} }, null, 2)}\n`
}

/** Which theme of the list the flip file shows now, by the name written into it; the first when it cannot tell. */
export function showing(flipText: string, options: readonly string[]): number {
  try {
    const name = String((JSON.parse(flipText) as { name?: unknown }).name)

    return Math.max(0, options.findIndex(one => SHOWING + label(one) === name))
  } catch {
    return 0
  }
}

/** A flip starting on theme number `at`; null when there is nothing to flip between. */
export function begin(options: readonly string[], at: number, dir: string): Browse | null {
  return options.length < 2 ? null : { options: [...options], at, original: options[at] ?? options[0]!, dir }
}

/** One theme on (`by` 1) or back (`by` -1), round the ends. */
export function step(browse: Browse, by: number): Browse {
  const count = browse.options.length

  return { ...browse, at: (((browse.at + by) % count) + count) % count }
}

/** The theme showing, as the setting spells it. */
export function shown(browse: Browse): string {
  return browse.options[browse.at] ?? browse.original
}

export function line(browse: Browse): string {
  return `Theme ${browse.at + 1} of ${browse.options.length}: ${label(shown(browse))}`
}
