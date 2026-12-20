// The starter moods. A recipe is a mood in a few values; derive.mjs turns it into every colour of a theme.
//   accent   the one colour that must be given: Claude's own colour in this theme
//   second   your side of the conversation; left out, it is worked out from the accent
//   vivid    0 grey to 1 neon
//   contrast 0 soft to 1 crisp
//   words    the mood as it was said, kept so the next recipe can be judged against it
export const RECIPES = [
  { slug: 'campfire', name: 'PW Campfire', words: 'warm, cosy, the little Claudes by the fire', accent: '#d97757', second: '#ffb000', vivid: 0.75, contrast: 0.7 },
  { slug: 'deep-sea', name: 'PW Deep Sea', words: 'calm, cool, far under water', accent: '#2ec4b6', second: '#6f9bff', vivid: 0.65, contrast: 0.65 },
  { slug: 'amber-monitor', name: 'PW Amber Monitor', words: 'an old amber screen in a dark room', accent: '#ffb000', second: '#ff8a3d', vivid: 0.8, contrast: 0.75 },
  { slug: 'arc-console', name: 'PW Arc Console', words: 'a sci-fi film console: ice blue with a warm spark', accent: '#4fd8ff', second: '#ffb347', vivid: 0.85, contrast: 0.8 },
  { slug: 'synthwave', name: 'PW Synthwave', words: 'neon at midnight, loud on purpose', accent: '#ff4fd8', second: '#3df2ff', vivid: 1, contrast: 0.85 },
  { slug: 'sakura', name: 'PW Sakura', words: 'a soft spring morning, petals', accent: '#ff9ec4', second: '#8fd6c1', vivid: 0.5, contrast: 0.6 },
  { slug: 'forest', name: 'PW Forest', words: 'moss, bark, quiet', accent: '#7bc67b', second: '#c9a66b', vivid: 0.5, contrast: 0.6 },
  { slug: 'ghost', name: 'PW Ghost', words: 'almost no colour: only meaning keeps its hue', accent: '#c8d3e0', second: '#9fb2c8', vivid: 0.25, contrast: 0.7 },
  { slug: 'green-phosphor', name: 'PW Green Phosphor', words: 'the other old screen: green glow on black', accent: '#4af626', second: '#b6ff8a', vivid: 0.8, contrast: 0.75 },
  { slug: 'seventies', name: 'PW Seventies', words: 'avocado and harvest gold, a wood-panel den', accent: '#a3ad4a', second: '#e0a030', vivid: 0.55, contrast: 0.65 },
  { slug: 'blueprint', name: 'PW Blueprint', words: 'a drafting table: blue paper, chalk-white lines', accent: '#6fa8ff', second: '#e8e4d0', vivid: 0.55, contrast: 0.75 },
  { slug: 'aurora', name: 'PW Aurora', words: 'northern lights: green ribbons over violet sky', accent: '#7cf0c0', second: '#b48cff', vivid: 0.8, contrast: 0.7 },
  { slug: 'cyberpunk', name: 'PW Cyberpunk', words: 'cyberpunk', accent: '#00e5ff', second: '#ff2bd6', vivid: 0.95, contrast: 0.8 },
  { slug: 'alien', name: 'PW Alien', words: 'reminiscent of the Alien movie, like all old green text terminals and that kinda vibe', accent: '#35f06a', second: '#ffb000', vivid: 0.8, contrast: 0.78 },
]
