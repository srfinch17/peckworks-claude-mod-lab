// The page's own script. build.mjs puts derive.mjs (its exports made plain) and RECIPES above this.
/* global derive, GROUPS, swatches, contrast, oklch, problems, RECIPES, DEFAULTS */

const $ = id => document.getElementById(id)
const stage = $('stage')
let current = { ...RECIPES[0] }
let isAutoSecond = false

// One recipe in, the whole page recoloured: the sample terminal, the legend, the page's own trim.
function apply() {
  const recipe = { ...current, second: isAutoSecond ? undefined : current.second }
  const theme = derive(recipe)

  for (const [token, color] of Object.entries(theme.overrides)) {
    document.documentElement.style.setProperty(`--${token}`, color)
  }

  document.documentElement.style.setProperty('--bg', $('bg').value)
  $('legend').innerHTML = GROUPS.map(
    group =>
      `<section><h3>${group.title}</h3><p>${group.why}</p><div class="chips">${group.tokens
        .map(token => `<button class="chip" data-show="${token}" title="${token} ${theme.overrides[token]}"><i style="background:${theme.overrides[token]}"></i>${token.replace('_FOR_SUBAGENTS_ONLY', ' helper').replace('rainbow_', '')}</button>`)
        .join('')}</div></section>`,
  ).join('')
  $('vividOut').textContent = Number(current.vivid).toFixed(2)
  $('contrastOut').textContent = Number(current.contrast).toFixed(2)
  // How readable plain text is on the terminal's background: under 7 is worth a look.
  const ratio = contrast(theme.overrides.text, $('bg').value)

  // The same checks the build runs, against the background picked here.
  const wrong = problems(theme, $('bg').value)

  $('read').textContent = `text on background ${ratio.toFixed(1)} : 1${ratio < 7 ? ' (low)' : ''}${wrong.length ? `\n${wrong.length} hard to read or tell apart:\n${wrong.join('\n')}` : '\nevery check passes'}`
  $('recipe').value = JSON.stringify({ ...recipe, slug: slugOf(current.name) })
  $('json').value = JSON.stringify(theme, null, 2)

  return theme
}

const slugOf = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'theme'

function cards() {
  $('cards').innerHTML = RECIPES.map((recipe, i) => {
    const dots = swatches(derive(recipe)).map(color => `<i style="background:${color}"></i>`).join('')

    return `<button class="card" data-pick="${i}"><b>${recipe.name}</b><span>${recipe.words}</span><div class="dots">${dots}</div></button>`
  }).join('')
}

function load(recipe) {
  current = { ...DEFAULTS, ...recipe }
  isAutoSecond = recipe.second === undefined
  $('name').value = current.name
  $('words').value = current.words ?? ''
  $('accent').value = current.accent
  $('second').value = current.second ?? derive(current).overrides.suggestion
  $('auto').checked = isAutoSecond
  $('vivid').value = current.vivid
  $('contrast').value = current.contrast
  apply()
}

// A mood nobody picked: any colours, rolled again until every check passes on the background picked here.
function roll() {
  const between = (lo, hi) => lo + Math.random() * (hi - lo)
  const step = x => Math.round(x * 20) / 20
  let best
  let fewest = Infinity

  for (let tries = 0; tries < 50; tries += 1) {
    const accent = oklch(between(0.66, 0.82), between(0.05, 0.22), between(0, 360))

    // Half the time your colour is worked out from Claude's, half the time it is its own roll.
    const recipe = { name: `PW Roll ${accent.slice(1)}`, words: 'rolled at random', accent, second: Math.random() < 0.5 ? undefined : oklch(between(0.7, 0.85), between(0.05, 0.2), between(0, 360)), vivid: step(between(0.3, 1)), contrast: step(between(0.5, 0.9)) }

    const wrong = problems(derive(recipe), $('bg').value).length

    // On a terminal colour the engine cannot serve (a light one: it makes dark themes), no roll passes: keep the least bad.
    if (wrong < fewest) {
      best = recipe
      fewest = wrong
    }

    if (wrong === 0) {
      break
    }
  }

  return best
}

document.addEventListener('click', e => {
  if (e.target.closest('#roll')) {
    load(roll())
  }

  const pick = e.target.closest('[data-pick]')

  if (pick) {
    load(RECIPES[Number(pick.dataset.pick)])
  }

  const copy = e.target.closest('[data-copy]')

  if (copy) {
    navigator.clipboard.writeText($(copy.dataset.copy).value).then(() => {
      copy.classList.add('done')
      setTimeout(() => copy.classList.remove('done'), 1200)
    })
  }

  if (e.target.id === 'save') {
    // A browser page cannot write into ~/.claude/themes; it hands over the file to drop there.
    const link = document.createElement('a')

    link.href = URL.createObjectURL(new Blob([$('json').value], { type: 'application/json' }))
    link.download = `${slugOf(current.name)}.json`
    link.click()
  }
})

// Hover a colour in the legend: every place the sample terminal uses it lights up.
document.addEventListener('mouseover', e => {
  const chip = e.target.closest('[data-show]')

  for (const el of stage.querySelectorAll('.lit')) {
    el.classList.remove('lit')
  }

  if (chip) {
    for (const el of stage.querySelectorAll(`[data-token="${chip.dataset.show}"]`)) {
      el.classList.add('lit')
    }
  }
})

for (const id of ['name', 'words', 'accent', 'second', 'vivid', 'contrast', 'bg', 'auto']) {
  $(id).addEventListener('input', () => {
    current = { ...current, name: $('name').value, words: $('words').value, accent: $('accent').value, second: $('second').value, vivid: Number($('vivid').value), contrast: Number($('contrast').value) }
    // Touching the second colour means it is chosen, not worked out.
    isAutoSecond = id === 'second' ? false : $('auto').checked
    $('auto').checked = isAutoSecond
    apply()
  })
}

cards()
// index.html?mood=3 opens on the fourth mood: for a link, and for photographing each one.
load(RECIPES[Number(new URLSearchParams(location.search).get('mood') ?? 0)] ?? RECIPES[0])
