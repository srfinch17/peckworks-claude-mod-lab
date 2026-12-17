// From a recipe (a mood in five values) to every colour of a Claude Code theme.
// Pure: no files, no engine. The page inlines this file, so it runs the same in Node and in a browser.
//
//   recipe { accent, second?, vivid, contrast }  ->  roles (what a thing MEANS)  ->  one colour a token
//
// Colours are worked out in OKLCH: L is how light a colour looks, C how colourful, H its hue in degrees.
// Two colours with the same L look equally bright, which plain RGB or HSL do not give, so "all the mode
// indicators at one brightness" is one number here.

// ---------------------------------------------------------------- colour maths

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const toLinear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

export function hexToRgb(hex) {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h

  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
}

export function hexToOklch(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s

  return { L, C: Math.hypot(A, B), H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 }
}

function oklchToRgb(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3

  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}

/** A colour by how light, how colourful and which hue. A colour a screen cannot show is made less colourful until it can. */
export function oklch(L, C, H) {
  let c = Math.max(0, C)
  let rgb = oklchToRgb(L, c, H)

  for (let i = 0; i < 40 && rgb.some(v => v < -0.0005 || v > 1.0005); i += 1) {
    c *= 0.94
    rgb = oklchToRgb(L, c, H)
  }

  return `#${rgb.map(v => Math.round(clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`
}

/** How readable one colour is on another, 1 (the same) to 21 (black on white). 4.5 is the usual floor for text. */
export function contrast(hexA, hexB) {
  const lum = hex => {
    const [r, g, b] = hexToRgb(hex).map(toLinear)

    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((x, y) => y - x)

  return (hi + 0.05) / (lo + 0.05)
}

// The shortest way round the colour wheel from one hue to another, in degrees (-180 to 180).
const turn = (from, to) => ((to - from + 540) % 360) - 180

// A hue that keeps its meaning (red still reads as red) but leans a little toward the theme's own colour.
const lean = (home, toward, by, limit) => (home + clamp(turn(home, toward) * by, -limit, limit) + 360) % 360

// ---------------------------------------------------------------- the meanings

// Where a meaning lives on the colour wheel. These do not move far: a theme may tint "error", never make it green.
const HOME = { red: 25, orange: 55, yellow: 95, green: 150, cyan: 200, blue: 255, indigo: 280, purple: 300, violet: 315, pink: 350 }

/**
 * The groups a person sees, in the order the page shows them. Every token belongs to exactly one:
 * things in one group share a colour family, so the screen can be read by colour.
 */
export const GROUPS = [
  { id: 'voice', title: 'Claude', why: 'Anything that is Claude speaking or working takes the theme’s main colour.', tokens: ['claude', 'claudeShimmer', 'briefLabelClaude', 'rate_limit_fill', 'rate_limit_empty'] },
  { id: 'you', title: 'You', why: 'Your side of the conversation takes the second colour: your messages, your input box, what you pick.', tokens: ['promptBorder', 'promptBorderShimmer', 'briefLabelYou', 'userMessageBackground', 'userMessageBackgroundHover', 'suggestion', 'selectionBg'] },
  { id: 'quiet', title: 'Quiet', why: 'Plain text and everything that should stay out of the way: greys, tinted slightly with the main colour.', tokens: ['text', 'inverseText', 'inactive', 'inactiveShimmer', 'subtle', 'composerSidebarBackground'] },
  { id: 'good', title: 'Good', why: 'It worked, it was added. Always a green, leaning toward the theme.', tokens: ['success', 'diffAdded', 'diffAddedDimmed', 'diffAddedWord'] },
  { id: 'bad', title: 'Bad', why: 'It failed, it was removed. Always a red.', tokens: ['error', 'diffRemoved', 'diffRemovedDimmed', 'diffRemovedWord'] },
  { id: 'care', title: 'Careful', why: 'Look before going on: warnings, and auto mode running by itself. Always a yellow or amber.', tokens: ['warning', 'warningShimmer'] },
  { id: 'ask', title: 'Asking you', why: 'Claude has stopped and needs an answer.', tokens: ['permission', 'permissionShimmer'] },
  { id: 'modes', title: 'Modes', why: 'Which mode the session is in. Each mode has its own hue, all at one brightness, so none shouts.', tokens: ['planMode', 'autoAccept', 'bashBorder', 'bashMessageBackgroundColor', 'fastMode', 'fastModeShimmer', 'effortUltra'] },
  { id: 'places', title: 'Places', why: 'Things outside the chat: memory notes, the editor, a merged pull request.', tokens: ['remember', 'memoryBackgroundColor', 'ide', 'merged'] },
  { id: 'agents', title: 'Helpers', why: 'Each helper agent’s name colour: eight hues at one brightness, so they tell apart without one looking more important.', tokens: ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'].map(c => `${c}_FOR_SUBAGENTS_ONLY`) },
  { id: 'rainbow', title: 'Rainbow', why: 'The ultrathink rainbow, at the theme’s own brightness and strength.', tokens: ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'].flatMap(c => [`rainbow_${c}`, `rainbow_${c}_shimmer`]) },
]

export const TOKENS = GROUPS.flatMap(group => group.tokens)

/** The four values a recipe may leave out. */
export const DEFAULTS = { vivid: 0.7, contrast: 0.7 }

/**
 * A recipe to a theme. `accent` is the one colour that must be given; `second` is worked out when absent
 * (150 degrees round the wheel: far enough to read as another voice, not so far as to fight).
 * `vivid` 0 to 1: grey to neon. `contrast` 0 to 1: soft to crisp.
 */
export function derive(recipe) {
  const vivid = clamp(recipe.vivid ?? DEFAULTS.vivid, 0, 1)
  const crisp = clamp(recipe.contrast ?? DEFAULTS.contrast, 0, 1)
  const a = hexToOklch(recipe.accent)
  const s = recipe.second ? hexToOklch(recipe.second) : { ...a, H: (a.H + 150) % 360 }
  // The most colourful any token may be, and how light the bright things are.
  const cMax = 0.045 + 0.15 * vivid
  const up = (crisp - 0.7) * 0.1
  const fg = 0.75 + up
  // A near-grey accent gives a near-grey theme: its own strength caps the main colours.
  const aC = Math.min(Math.max(a.C, 0.02), cMax * 1.15)
  const sC = Math.min(Math.max(s.C, 0.02), cMax)
  const tint = Math.min(0.018, 0.006 + a.C * 0.08)
  // Green leans least: a little way toward yellow it turns olive, and stops reading as "it worked".
  const good = lean(HOME.green, a.H, 0.2, 9)
  const bad = lean(HOME.red, a.H, 0.2, 14)
  const care = lean(HOME.yellow - 10, a.H, 0.2, 14)
  // A mode's hue: its home, leaning a little to the theme.
  const mode = home => lean(home, a.H, 0.15, 18)
  const bash = mode(HOME.pink)
  const memory = mode(HOME.blue + 10)
  const o = {}

  // Claude: the accent as given, kept inside a readable band of lightness.
  o.claude = oklch(clamp(a.L, 0.64, 0.82) + up, aC, a.H)
  o.claudeShimmer = oklch(clamp(a.L, 0.64, 0.82) + 0.13 + up, aC * 0.7, a.H)
  o.briefLabelClaude = o.claude
  o.rate_limit_fill = oklch(0.7 + up, aC, a.H)
  o.rate_limit_empty = oklch(0.33, Math.min(aC, 0.035), a.H)

  // You: the second colour. The input border is on screen all day, so it is the calmest of them.
  o.promptBorder = oklch(0.58 + up, sC * 0.55, s.H)
  o.promptBorderShimmer = oklch(0.78 + up, sC * 0.7, s.H)
  o.briefLabelYou = oklch(fg + 0.04, sC * 0.9, s.H)
  o.userMessageBackground = oklch(0.27, Math.min(sC, 0.035), s.H)
  o.userMessageBackgroundHover = oklch(0.32, Math.min(sC, 0.045), s.H)
  o.suggestion = oklch(fg + 0.04, sC, s.H)
  o.selectionBg = oklch(0.38, Math.min(sC, 0.075), s.H)

  // Quiet: greys that carry a breath of the accent.
  o.text = oklch(0.91 + up * 0.6, tint, a.H)
  o.inverseText = oklch(0.17, tint, a.H)
  o.inactive = oklch(0.66 + up, tint * 1.3, a.H)
  o.inactiveShimmer = oklch(0.8 + up, tint * 1.3, a.H)
  o.subtle = oklch(0.43 + up, tint * 1.5, a.H)
  o.composerSidebarBackground = oklch(0.2, tint, a.H)

  // Good, bad, careful: hues that keep their meaning. Backgrounds are dark enough for text to sit on.
  o.success = oklch(fg + 0.04, cMax, good)
  o.diffAdded = oklch(0.34, Math.min(cMax, 0.085), good)
  o.diffAddedDimmed = oklch(0.26, 0.04, good)
  o.diffAddedWord = oklch(0.46, Math.min(cMax * 1.2, 0.13), good)
  o.error = oklch(fg - 0.04, cMax * 1.1, bad)
  o.diffRemoved = oklch(0.34, Math.min(cMax, 0.095), bad)
  o.diffRemovedDimmed = oklch(0.26, 0.045, bad)
  o.diffRemovedWord = oklch(0.46, Math.min(cMax * 1.2, 0.14), bad)
  o.warning = oklch(fg + 0.08, cMax, care)
  o.warningShimmer = oklch(fg + 0.17, cMax * 0.6, care)

  // Asking you: a blue-violet that is none of the signals above.
  o.permission = oklch(fg, cMax, mode(HOME.indigo - 10))
  o.permissionShimmer = oklch(fg + 0.11, cMax * 0.7, mode(HOME.indigo - 10))

  // Modes: one brightness, a hue each.
  o.planMode = oklch(fg, cMax, mode(HOME.cyan))
  o.autoAccept = oklch(fg, cMax, mode(HOME.purple))
  o.bashBorder = oklch(fg, cMax, bash)
  o.bashMessageBackgroundColor = oklch(0.26, 0.04, bash)
  o.fastMode = oklch(fg, cMax, mode(HOME.orange))
  o.fastModeShimmer = oklch(fg + 0.12, cMax * 0.7, mode(HOME.orange))
  o.effortUltra = oklch(fg + 0.04, cMax, mode(HOME.violet + 15))

  // Places.
  o.remember = oklch(fg, cMax, memory)
  o.memoryBackgroundColor = oklch(0.26, 0.04, memory)
  o.ide = oklch(fg - 0.03, cMax, mode(HOME.blue - 15))
  o.merged = oklch(fg - 0.03, cMax, mode(HOME.purple + 5))

  // Helpers and the rainbow: named hues, so they stay near home, at the theme's brightness and strength.
  for (const name of ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']) {
    o[`${name}_FOR_SUBAGENTS_ONLY`] = oklch(fg, cMax, lean(HOME[name], a.H, 0.08, 8))
  }

  for (const name of ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet']) {
    o[`rainbow_${name}`] = oklch(fg + 0.02, cMax, HOME[name])
    o[`rainbow_${name}_shimmer`] = oklch(fg + 0.13, cMax * 0.65, HOME[name])
  }

  return { name: recipe.name, base: 'dark', overrides: o }
}

/** The five colours that sum a theme up, for a card: Claude, you, good, bad, careful. */
export const swatches = theme => ['claude', 'suggestion', 'success', 'error', 'warning'].map(token => theme.overrides[token])
