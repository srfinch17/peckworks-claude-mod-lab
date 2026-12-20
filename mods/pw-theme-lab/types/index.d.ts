/** A flip through the themes that is going on now. */
export type Browse = {
  /** Every theme to flip through, as the setting spells them (`dark`, `custom:pw-forest`). */
  options: string[]
  /** Which of them is showing. */
  at: number
  /** The theme that was showing when the flip began, to go back to. */
  original: string
  /** The person's themes folder, where the flip file is. */
  dir: string
}

declare module 'claude-code' {
  interface PluginState {
    'pw-theme-lab': { browse: Browse | null }
  }
}
