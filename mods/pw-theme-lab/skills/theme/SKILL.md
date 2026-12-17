---
name: theme
description: Make a Claude Code colour theme from a mood, a scene or a single colour the person names ("make me a theme", "I feel like a rainy arcade", "something amber", "new theme"), or adjust one made this way ("less neon", "make my side blue").
---

# A theme from a mood

The person says a mood or a colour. You pick four values, a script works out all 63 theme colours
from them and checks they are readable, and the theme shows up in `/theme`. The person never picks
63 colours, and neither do you.

## 1. Write the recipe

A recipe is one small JSON object:

```json
{ "slug": "rainy-arcade", "name": "PW Rainy Arcade", "words": "a rainy arcade at night", "accent": "#7a5cff", "second": "#ff6ac1", "vivid": 0.85, "contrast": 0.75 }
```

- `words`: the mood as the person said it, word for word.
- `name`: starts with `PW `, two or three words. `slug`: the same in lower case with dashes, no `pw-`.
- `accent`: Claude's colour, the one colour the mood is most about. Any hex: the script keeps it
  light enough to read.
- `second`: the person's own side (their messages, the input box, what they pick). A companion or a
  contrast to the accent. Leave it out and it is worked out, 150 degrees round the colour wheel.
- `vivid`: 0 grey to 1 neon. Calm, soft, foggy: 0.25 to 0.5. Ordinary: 0.6 to 0.75. Loud: 0.85 to 1.
- `contrast`: 0 soft to 1 crisp. Gentle: 0.55 to 0.65. Ordinary: 0.7. Sharp: 0.8 to 0.9.

Good is always a green, bad a red, careful a yellow, in every theme: the recipe cannot change that,
so do not spend the accent on trying. If the accent is itself green, red or amber, the script moves
those signals a step away from it so they can still be told apart.

## 2. Make the theme

Write the recipe to a file in the system's temp folder, then run:

```
node "${CLAUDE_PLUGIN_ROOT}/lab/build.mjs" --add "<path to the recipe file>"
```

It prints the theme file it wrote in `~/.claude/themes/`. If it stops with a list of lines such as
`quiet text on the terminal: 4.31, needs 4.5`, the recipe broke a readability check: change the
recipe (usually `contrast` up) and run it again. Do not edit the theme file by hand.

## 3. Hand it over

Tell the person the theme's name and that it is in `/theme` now (a running session picks it up
without a restart; the very first custom theme on a machine may need one restart). Say in one line
what you chose for Claude's colour and theirs, and offer the three easy changes: more or less vivid,
softer or crisper, a different colour for either side. A change is the same recipe with one value
moved, run again under the same `slug`.

To look before choosing, the preview page is `${CLAUDE_PLUGIN_ROOT}/lab/index.html`: it opens in a
browser with no server, shows a sample terminal in each starter mood, and has a Random button.

## Limits to say when they matter

- The themes are dark themes, checked on a near-black terminal (`#0c0c0c`). On a lighter background
  the quiet grey text is the first thing to get hard to read.
- Good, bad and careful differ in hue and in lightness. Someone who cannot tell red from green
  still has the lightness, but Claude Code's own daltonized themes do that job better.
