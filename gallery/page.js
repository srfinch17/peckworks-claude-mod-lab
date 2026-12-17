// The gallery's own code. M is the base mod's scene module, put above this by build.mjs: every
// figure, button label, hint, grid and picture on the page comes from it.
// What a press DOES lives in the mod's register.tsx, which needs the engine, so it is acted out
// here. The words said (feed, act, tick, the command answers) are copied from register.tsx:
// change one, change the other.
onerror = message => document.body.insertAdjacentHTML('afterbegin', `<div id="fail">The gallery broke: ${message}</div>`)

Uint8Array.prototype.toBase64 ??= function () {
  return btoa(String.fromCharCode(...this))
}

const $ = pick => document.querySelector(pick)
const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')
// Only a changed drawing is written: a button that was replaced mid-click would lose the click.
const drawn = new WeakMap()
const put = (node, html) => {
  if (node !== null && drawn.get(node) !== html) {
    drawn.set(node, html)
    node.innerHTML = html
  }
}
const runs = list =>
  list.map(run => `<span${run.isDim ? ' class="d"' : ''} style="${run.color ? `color:${run.color};` : ''}${run.isItalic ? 'font-style:italic;' : ''}${run.isBold ? 'font-weight:700' : ''}">${esc(run.text)}</span>`).join('')
const rows = list => list.map(row => `<div>${runs(row)}</div>`).join('')
const button = (what, label) => `<button class="btn" data-do="${what}">${esc(label)}</button>`

// A Raster's cells back to coloured text, one span a cell.
function grid(encoded, cols) {
  const words = new Uint32Array(Uint8Array.from(atob(encoded), one => one.charCodeAt(0)).buffer)
  const paint = n => (n === 0x01000000 ? 'transparent' : `#${n.toString(16).padStart(6, '0')}`)
  let html = ''

  for (let i = 0; i < words.length / 3; i += 1) {
    html += `<span style="color:${paint(words[i * 3 + 1])};background:${paint(words[i * 3 + 2])}">${String.fromCodePoint(words[i * 3])}</span>${i % cols === cols - 1 ? '\n' : ''}`
  }

  return html
}

// ---------------------------------------------------------------- the pretend session

const HOUR = 3_600_000
const START = 1_800_000_000_000
const NEWER = '2.1.360'
const lived = () => ({
  now: START, speed: 1, ttlMs: HOUR, expiry: START + 42 * 60_000, isBusy: false, isAuto: false, renewals: 0, fedAt: null, update: null,
  tokens: 300_000, limit: 400_000, cost: 4.2, week: 23, effort: 'high', hasPet: false, isNarrow: false, isHidden: false, told: null, toast: '',
  log: [{ who: 'note', text: 'A pretend session, part-way through a long chat. Press a button, type below, or use the knobs under this box.' }],
})
let s = lived()
let frame = 0
let toastTimer = 0

const facts = () => ({
  model: 'claude-fable-5-2', effort: s.effort, contextPct: s.tokens > 0 ? (s.tokens / s.limit) * 100 : null, contextTokens: s.tokens || null, contextLimit: s.limit,
  costUsd: s.cost, weekPct: s.week, cacheLeftMs: s.expiry === null ? null : s.expiry - s.now, cacheTtlMs: s.ttlMs, recacheTokens: null,
  isBusy: s.isBusy, isAuto: s.isAuto, renewals: s.renewals, fedAt: s.fedAt, update: s.update,
})
const say = (who, text) => s.log.push({ who, text })
const minutes = ms => (ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`)
// Real seconds, and dropped if the session was started over meanwhile.
const later = (ms, then, mine = s) => setTimeout(() => mine === s && then(), ms)

function toast(text, ms = 9000) {
  s.toast = text
  clearTimeout(toastTimer)
  toastTimer = later(ms, () => (s.toast = ''))
}

// The dollars are made up: a read at a small part of the price, a write at all of it.
function feed(isAuto) {
  if (s.isBusy) {
    return 'A turn is running, so the cache is in use and needs no keep-warm.'
  }

  if (s.tokens === 0) {
    s.isAuto = false

    return `The request went out, but the cache was neither read nor written, so nothing changed.${isAuto ? ' Auto switched itself off.' : ''}`
  }

  const isCold = s.expiry === null || s.expiry <= s.now

  s.fedAt = s.now
  s.expiry = s.now + s.ttlMs
  s.renewals += isAuto ? 1 : 0
  s.cost += (s.tokens / 1_000_000) * (isCold ? 6 : 0.5)

  return isCold
    ? `Relit: ${M.thousands(s.tokens)} tokens written to the cache at full price. It holds for ${minutes(s.ttlMs)} from now.`
    : `Kept warm: ${M.thousands(s.tokens)} tokens read back from the cache, so it holds for another ${minutes(s.ttlMs)}.`
}

// A turn: Claude works for three real seconds, the conversation grows, and the cache starts a new life.
function turn(reply, grow = 6000) {
  s.isBusy = true
  s.renewals = 0
  s.effort ??= 'high'
  later(3000, () => {
    s.isBusy = false
    s.tokens += grow
    s.cost = (s.cost ?? 0) + 0.21
    s.expiry = s.now + s.ttlMs
    say('claude', reply)
  })
}

function act(what) {
  switch (what) {
    case 'feed':
      return feed(false)
    case 'auto':
      s.isAuto = !s.isAuto
      s.renewals = 0

      return s.isAuto
        ? 'Auto is ON. Just before the cache runs out, the conversation is read back from the cache, which renews it. Each time costs a cache read of the whole conversation (a small part of full price, not free). It stops by itself after a few times with no message from you.'
        : 'Auto is OFF. The cache runs down by itself, and you are told when it cools.'
    case 'compact': {
      const before = s.tokens

      s.isBusy = true
      later(2500, () => {
        s.isBusy = false
        s.tokens = Math.max(8000, Math.round(before * 0.12))
        s.expiry = s.now + s.ttlMs
        say('note', `Conversation compacted: ${M.thousands(before)} tokens became ${M.thousands(s.tokens)}. Watch the context meter. (Made-up sizes.)`)
      })

      return 'Compacting: the conversation is being summarized, so every message after this one is small.'
    }
    case 'update':
      later(2500, () => {
        s.update = null
        say('note', 'In a real session a helper window restarts Claude Code on the new version and reopens this same chat. The button then goes away.')
      })

      return 'Moving this chat to the new version. It reopens in the new window.'
    case 'eli5':
    case 'wrapup':
      say('you', M.PROMPTS[what])
      turn(what === 'eli5' ? '(Claude would now explain its last answer in plain words. A made-up reply.)' : '(Claude would now save up to 3 things, fix wrong notes and write the next step. A made-up reply.)')

      return what === 'eli5' ? 'Asked Claude to explain the last answer simply.' : 'Asked Claude to close out the session.'
  }
}

// What is typed at the prompt.
function run(text) {
  const [command, word = ''] = text.trim().toLowerCase().split(/\s+/)

  say('you', text.trim())

  if (command === '/pwbase' && (word === 'now' || word === 'auto')) {
    say('note', act(word === 'now' ? 'feed' : 'auto'))
  } else if (command === '/pwbase' && word === 'hide') {
    s.isHidden = !s.isHidden
    say('note', s.isHidden ? 'The band is hidden. /pwbase hide brings it back.' : 'The band is back.')
  } else if (command === '/pwbase') {
    say('note', `${M.describe(M.look(facts(), s.now))} Auto is ${s.isAuto ? 'on' : 'off'}. Words after /pwbase: now, auto, big, hide.`)
    $('#pane').scrollIntoView({ behavior: 'smooth', block: 'center' })
  } else if (command === '/wrapup') {
    say('note', 'Closing out the session.')
    act('wrapup')
  } else if (command === '/compact') {
    say('note', act('compact'))
  } else if (command.startsWith('/')) {
    say('note', `${command} is not part of this mod, so the gallery does not act it out.`)
  } else {
    turn('(A made-up reply. This page never talks to Claude.)')
  }
}

// Puts the cache where a phase starts, with a conversation worth caching, and says nothing about it.
function jump(phase) {
  if (phase === 'none') {
    Object.assign(s, { expiry: null, tokens: 0, cost: null, effort: null, fedAt: null, isBusy: false })
  } else {
    Object.assign(s, {
      tokens: s.tokens || 300_000, cost: s.cost ?? 4.2, effort: s.effort ?? 'high', fedAt: null, isBusy: false,
      expiry: s.now + (phase === 'warm' ? s.ttlMs * 0.7 : phase === 'cooling' ? M.coolingMs(s.ttlMs) * 0.5 : -12 * 60_000),
    })
  }

  s.told = phase
}

// The things the mod says by itself, each set up two seconds before it happens.
function show(what) {
  jump('warm')
  s.speed = 1
  s.isAuto = what === 'kept' || what === 'stopped'
  s.renewals = what === 'stopped' ? M.cap(s.ttlMs) : 0

  if (what === 'cooling') {
    s.expiry = s.now + M.coolingMs(s.ttlMs) + 2000
  } else if (what === 'cold') {
    s.expiry = s.now + 2000
    s.told = 'cooling'
  } else {
    s.expiry = s.now + Math.max(45_000, s.ttlMs * 0.05) + 2000
    s.told = 'cooling'
  }
}

// One look, as the mod's tick does it: say a change of phase once, and let Auto act when it is due.
function step(ms) {
  s.now += ms

  const scene = M.look(facts(), s.now)
  const left = s.expiry === null ? null : s.expiry - s.now
  const isCovered = s.isAuto && s.renewals < M.cap(s.ttlMs)

  if (scene.phase !== s.told) {
    const isFirst = s.told === null

    s.told = scene.phase

    if (!isFirst && scene.tokens >= 20_000 && (scene.phase === 'cold' || (scene.phase === 'cooling' && !isCovered))) {
      toast(`${M.describe(scene)} ${scene.phase === 'cold' ? 'Compact first, or just carry on.' : 'Press Keep warm to keep it, or compact now while it is cheap.'}`, 12_000)
    }
  }

  if (s.isAuto && !s.isBusy && left !== null && left > 0 && left < Math.max(45_000, s.ttlMs * 0.05)) {
    if (isCovered) {
      toast(feed(true))
    } else {
      s.isAuto = false
      toast(`PW Base: kept the cache warm ${M.cap(s.ttlMs)} times with no message from you, so Auto stopped.`)
    }
  }
}

// ---------------------------------------------------------------- the parts

const made = over => M.look({ model: 'claude-fable-5-2', effort: 'high', contextPct: 42, contextTokens: 168_000, contextLimit: 400_000, costUsd: 1.23, weekPct: 23, cacheLeftMs: 42 * 60_000, cacheTtlMs: HOUR, recacheTokens: null, isBusy: false, isAuto: false, renewals: 0, fedAt: null, ...over }, START)
const STATES = [
  ['Warm', 'One roasts a marshmallow until it is brown and eats it. One dances. One juggles two sparks.', made({}), 3],
  ['Working', 'One runs flat out. One thinks until an idea lands. One hauls logs to a roaring fire.', made({ isBusy: true }), 3],
  ['Just fed', 'Right after Keep warm: a wave goes down the line and sparks fly, for 20 seconds.', made({ cacheLeftMs: HOUR - 3000, fedAt: START - 3000 }), 3],
  ['Cooling', 'One shivers. One blows on the embers, and the flame jumps. One paces, worried.', made({ cacheLeftMs: 7 * 60_000 }), 3],
  ['Cold', 'The fire is out and it snows. One is frozen stiff, one rattles, one does jumping jacks.', made({ cacheLeftMs: -12 * 60_000 }), 3],
  ['Not lit yet', 'A new chat, nothing sent. One sleeps, one waves at you, one looks about.', made({ cacheLeftMs: null, contextTokens: null, contextPct: null, costUsd: null, effort: null }), 3],
  ['Narrow window', 'Under 100 columns there is room for one Claude and no fire.', made({}), 1],
]
const PHASES = ['none', 'working', 'warm', 'cooling', 'cold']
const LEFT = { none: null, working: 1, warm: 42 * 60_000, cooling: 7 * 60_000, cold: -12 * 60_000 }
const QUIPS = [...PHASES, 'stuffed'].map(name => {
  const phase = name === 'stuffed' ? 'warm' : name

  return [name, [...new Set([0, 1, 2, 3].map(n => M.look({ ...facts(), contextPct: name === 'stuffed' ? 90 : 40, isBusy: phase === 'working', cacheLeftMs: LEFT[phase] }, n * 300_000).quip))]]
})
const PRESSES = [
  ['feed', 'warm', 'Sends one tiny throwaway question over the conversation, so it is read back from the cache. That starts the cache\'s clock again. It costs a cache read of the whole conversation: small, not free.', '$.model.fork'],
  ['feed', 'cold', 'The same request, but the cache is gone, so the whole conversation is written to it again at full price.', '$.model.fork'],
  ['auto', 'warm', 'Keep warm, done for you just before the cache runs out. Off until you press it. It stops by itself after 3 times in a row (12 on a five-minute cache) with no message from you.', '$.clock.every'],
  ['compact', 'warm', 'Runs Claude Code\'s own /compact: the chat is summarized, so every later message is smaller. On a cold cache it moves to the front as "Compact first".', '$.command.run'],
  ['eli5', 'warm', 'Sends a message as you, asking Claude to explain its last answer in plain words.', '$.prompt.submit'],
  ['wrapup', 'warm', 'Sends a message as you with a closing checklist: save what matters, fix wrong notes, write the next step.', '$.prompt.submit'],
  ['update', 'warm', 'Only there when a newer Claude Code is installed than the one this chat runs on. Restarts the chat on it and reopens it.', '$.process.run'],
]
const card = (title, demo, what, how, uses) =>
  `<article class="card"><h3>${title}</h3><div class="demo">${demo}</div><p><b>What it is</b>${what}</p><p><b>How it works</b>${how}</p><div class="uses">${uses.map(one => `<code>${one}</code>`).join('')}</div></article>`

$('#parts').innerHTML = [
  ['Above the prompt', [
    card(
      'The little Claudes',
      `<div class="shots">${STATES.map(([name, words], i) => `<figure><pre class="raster" id="shot${i}"></pre><figcaption><b>${name}.</b> ${words}</figcaption></figure>`).join('')}</div>`,
      'Three small Claudes round a campfire. The fire is the cache, and it is as tall as the time the cache has left. What the Claudes do tells you its state at a glance.',
      'Each picture is a grid of half-block characters, two pixels to a character. The mod repaints only that grid, five times a second, so nothing else on screen flickers.',
      ['Raster', '$.ui.blit', '$.clock.every'],
    ),
    card(
      'The buttons',
      PRESSES.map(([what, phase, words, call]) => `<div class="line">${button(`press:${what}:${phase}`, M.options(phase, false, NEWER).find(one => one.act === what).label)}<small>${words} <code>${call}</code></small></div>`).join(''),
      'Only the buttons that fit the moment are on show: a new chat has Auto alone, a cold cache offers Compact first. Press one here and watch the session at the top of the page.',
      'A press runs the action and answers in a toast. Two of them (ELI5, Wrap up) type a message for you; the rest never add to the chat.',
      ['Button', '$.ui.toast'],
    ),
    card(
      'The cache figure',
      `<div id="cachenow"></div><br>${PHASES.map(phase => runs(M.bandRows(made({ isBusy: phase === 'working', cacheLeftMs: LEFT[phase] }), true, true)[0])).join('<br>')}`,
      'After each message, Anthropic keeps a copy of the conversation for a while: the cache. While it is kept (warm), your next message re-reads the chat at a small part of the price. Once it runs out (cold), the next message pays full price for all of it.',
      'Top line: the session now. Warm turns to cooling for the last fifth of its life (12 minutes of an hour, 1 minute of five). The sign changes with the word, so it reads without colour.',
      ['$.session.usage', 'session.measure'],
    ),
    card(
      'What the Claudes say',
      QUIPS.map(([phase, list]) => `<div class="line"><span class="d">${phase}</span><span><i>${list.map(esc).join('<br>')}</i></span></div>`).join(''),
      'One line beside the cache figure, a new one every five minutes. Past 85% context they complain about being stuffed instead.',
      'A fixed list for each state, picked by the clock, so the words do not churn while you read.',
      ['Text'],
    ),
    card(
      'The hint line',
      '<div id="hintshort" class="d"></div><br><div id="hintlong" class="d"></div>',
      'One dim row under the buttons that says what each will do before you press it. Each hint starts with its button\'s icon.',
      'Top: the short form the terminal shows, cut to fit one row. Bottom: the full form the apps and the pane show. Both follow the session above.',
      ['Text'],
    ),
    card(
      'Things it says by itself',
      [['cooling', 'The cache starts cooling'], ['cold', 'The cache goes cold'], ['kept', 'Auto keeps it warm'], ['stopped', 'Auto reaches its limit']].map(([what, label]) => `<div class="line">${button(`show:${what}`, label)}<small>happens two seconds after you press</small></div>`).join(''),
      'A toast is a short notice that shows for a few seconds and goes. The mod sends one when the cache starts cooling, when it goes cold, and each time Auto acts.',
      'It looks every five seconds and speaks only when the state changes. It stays quiet for a chat under 20,000 tokens, which is too small to be worth a word.',
      ['$.ui.toast', '$.clock.every'],
    ),
  ]],
  ['Under the prompt', [
    card(
      'Session figures',
      `<div id="fignow"></div><br>${['low', 'medium', 'high', 'xhigh', 'max'].map(effort => runs(M.statusRows(made({ effort }))[0])).join('<br>')}`,
      'The model, how hard it is thinking, and the estimated cost, at the right end of the status line. Your own status line (folder, git branch) keeps the left.',
      'Thinking has a colour for each level. Money is green. The cost is Claude Code\'s estimate at list price, not a bill. In a window too narrow for both, the figures stack under your lines.',
      ['StatusLine', 'turn.step'],
    ),
    card(
      'Heat meters',
      '<input type="range" id="heat" min="0" max="100" value="75" aria-label="How full"><div id="heatbars"></div>',
      'Context is how much of the chat\'s room is used. Week is how much of your seven-day allowance is used. Drag the slider: each cell has its own colour, so the far end of the bar shows how hot it is.',
      'Context is measured against the limit that applies to you (400k here), not the model\'s full window, so the bar is honest about how close a compaction is.',
      ['$.session.usage'],
    ),
    card(
      'Room for a buddy',
      `<div class="line">${button('toggle:hasPet', 'Buddy on / off')}<small>watch the cache row in the session above</small></div>`,
      'A /buddy pet sits beside the prompt and speaks in a bubble over the right end of the band. The mod makes room by dropping the Claudes\' line.',
      'It is told how wide the status row is. When that row is at least 8 columns narrower than the band, something is sitting beside the prompt. (The pet drawn here is a stand-in.)',
      ['StatusLine'],
    ),
  ]],
  ['Elsewhere', [
    card(
      'The pane',
      '<div id="pane"></div><div id="panewords" class="d"></div>',
      'The same scene as one moving picture, for the desktop and phone apps, which have no character grid. /pwbase big opens it. It follows the session above.',
      'One star is 50,000 tokens held. The log pile is how many times Auto will still act. The flame shrinks by itself over the cache\'s whole life, so the picture is redrawn only when its words change.',
      ['Pane', 'Svg', '$.ui.open'],
    ),
    card(
      'Slash commands',
      [['/pwbase', 'say the state in words and open the picture'], ['/pwbase now', 'keep warm now'], ['/pwbase auto', 'Auto on or off'], ['/pwbase big', 'the picture as a full pane'], ['/pwbase hide', 'hide the band, or bring it back'], ['/wrapup', 'the Wrap up button, typed']].map(([text, words]) => `<div class="line">${button(`run:${text}`, text)}<small>${words}</small></div>`).join(''),
      'Everything a button does can also be typed. Press one here, or type it at the pretend prompt above.',
      'The mod registers the command when the session starts and answers it with a line of text. Hidden is the one choice it remembers between sessions.',
      ['$.command.register', 'command.run', '$.store'],
    ),
  ]],
].map(([group, cards]) => `<h2>${group}</h2><div class="grid">${cards.join('')}</div>`).join('')

// ---------------------------------------------------------------- drawing

const PET = ' (\\_/)\n ( o.o)\n  buddy'
const knob = (what, label, isOn) => `<button class="knob${isOn ? ' on' : ''}" data-do="${what}">${label}</button>`

function render() {
  const scene = M.look(facts(), s.now)
  const dudes = s.isNarrow ? 1 : 3

  $('#term').className = s.isNarrow ? 'narrow' : ''
  put($('#log'), s.log.slice(-6).map(one => `<div class="${one.who}">${esc(one.text)}</div>`).join(''))
  put($('#toast'), esc(s.toast))
  $('#band').hidden = s.isHidden
  put($('#dudes'), grid(M.cells(scene, frame, dudes), M.rasterColumns(dudes)))
  put($('#bandrows'), rows(M.bandRows(scene, true, s.hasPet)))
  put($('#buttons'), M.options(scene.phase, scene.isAuto, scene.update).map(one => button(`press:${one.act}`, one.label)).join(''))
  put($('#hint'), esc(M.hints(scene.phase, scene.isAuto, scene.update, true)))
  put($('#mine'), rows(M.statusRows(scene)))
  put($('#pet'), s.hasPet ? PET : '')

  put(
    $('#knobset'),
    `<span class="set"><span class="d">time</span>${[1, 60, 600].map(n => knob(`speed:${n}`, `${n}x`, s.speed === n)).join('')}</span>` +
      `<span class="set"><span class="d">cache lasts</span>${knob('ttl:3600000', '1 hour', s.ttlMs === HOUR)}${knob('ttl:300000', '5 min', s.ttlMs !== HOUR)}</span>` +
      `<span class="set"><span class="d">jump to</span>${[['none', 'not lit'], ['warm', 'warm'], ['cooling', 'cooling'], ['cold', 'cold']].map(([phase, label]) => knob(`jump:${phase}`, label, !s.isBusy && scene.phase === phase)).join('')}</span>` +
      `<span class="set">${knob('toggle:hasPet', 'buddy', s.hasPet)}${knob('toggle:isNarrow', 'narrow window', s.isNarrow)}${knob('newer', 'update waiting', s.update !== null)}${knob('reset', 'start over', false)}</span>`,
  )
  put($('#clock'), `session clock +${minutes(s.now - START)}`)

  STATES.forEach(([, , shot, count], i) => put($(`#shot${i}`), grid(M.cells(shot, frame, count), M.rasterColumns(count))))
  put($('#cachenow'), runs(M.bandRows(scene, true, true)[0]))
  put($('#hintshort'), esc(M.hints(scene.phase, scene.isAuto, scene.update, true)))
  put($('#hintlong'), esc(M.hints(scene.phase, scene.isAuto, scene.update)))
  put($('#fignow'), runs(M.statusRows(scene)[0]))
  put($('#heatbars'), rows(M.statusRows({ ...scene, contextPct: Number($('#heat').value), weekPct: Number($('#heat').value) }).slice(1)))
  // The picture moves by itself: it is written again only when the scene's words change.
  put($('#pane'), M.drawScene(scene))
  put($('#panewords'), esc(M.describe(scene)))
}

document.addEventListener('click', event => {
  const [verb, a, b] = event.target.closest('[data-do]')?.dataset.do.split(':') ?? []

  if (verb === 'press') {
    // A button that is not on show right now: go to the moment it is.
    if (a === 'update') {
      s.update = NEWER
    } else if (b !== undefined) {
      const now = M.look(facts(), s.now).phase
      const isLit = now === 'warm' || now === 'cooling'

      if (a === 'feed' ? (b === 'cold' ? now !== 'cold' : !isLit) : now === 'none') {
        jump(b)
      }
    }

    toast(act(a))
  } else if (verb === 'run') {
    run(a)
  } else if (verb === 'show') {
    show(a)
  } else if (verb === 'jump') {
    jump(a)
  } else if (verb === 'speed') {
    s.speed = Number(a)
  } else if (verb === 'ttl') {
    s.ttlMs = Number(a)
    jump(s.expiry === null ? 'none' : 'warm')
  } else if (verb === 'toggle') {
    s[a] = !s[a]
  } else if (verb === 'newer') {
    s.update = s.update === null ? NEWER : null
  } else if (verb === 'reset') {
    clearTimeout(toastTimer)
    s = lived()
  }

  if (verb !== undefined) {
    render()
  }
})

$('#prompt').addEventListener('submit', event => {
  event.preventDefault()

  if ($('#say').value.trim() !== '') {
    run($('#say').value)
    $('#say').value = ''
    render()
  }
})

// A link can press things: index.html#press:compact:warm,toggle:hasPet
for (const what of decodeURIComponent(location.hash.slice(1)).split(',').filter(Boolean)) {
  const node = Object.assign(document.createElement('i'), { hidden: true })

  node.dataset.do = what
  document.body.append(node)
  node.click()
  node.remove()
}

const isStill =matchMedia('(prefers-reduced-motion: reduce)').matches

setInterval(() => {
  frame += isStill ? 0 : 1

  // In steps of 15 pretend seconds at most, so fast time cannot jump over the moment Auto acts.
  for (let ms = 200 * s.speed; ms > 0; ms -= 15_000) {
    step(Math.min(ms, 15_000))
  }

  render()
}, 200)
render()
