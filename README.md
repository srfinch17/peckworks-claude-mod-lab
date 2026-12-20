# peckworks-claude-mod-lab

A lab for Claude Code mods: small programs that run inside Claude Code and change it.
One folder a mod under `mods/`, plus the tools to check one, look at it, and load it.

## The mods

### pw-claude-mod-base

A status band above the prompt, with little animated Claudes sitting around a campfire.
The fire is the prompt cache: it burns down as the cache ages, and goes out when the cache does.

What it shows:

| | |
|---|---|
| Model | the session's model, as `/model` names it |
| Thinking | the thinking level of the last request (`--` before the first) |
| Context | how full the context is, as a meter and a percentage of the limit that applies: the model's window, or a smaller compaction window when you have set one (`35% of 400k`) |
| Week | how much of the account's seven-day usage window is used (`--` when the account reports none) |
| Cost | the engine's estimate for the session at list price. Not a bill |
| Cache | warm, cooling (the last fifth of its life), cold, or in use, with the time left |
| The Claudes | each has its own act for every state. Warm: one roasts a marshmallow and eats it, one dances, one juggles sparks. Working: one runs, one thinks until the idea lands, one hauls logs. Fed: a wave down the line. Cooling: one shivers, one blows on the embers, one paces. Cold: snow falls, one is frozen under a snow cap, one rattles, one does jumping jacks. Nothing sent yet: one sleeps, one waves, one looks about |

Each figure has its own colour: the model in Claude orange, thinking by level (green low, cyan
medium, violet high, pink above that), context and week green then amber from 60% and red from
85%, cost in gold, and the cache green while warm, amber while cooling, blue when cold, cyan while
in use. Labels are dim, so the values stand out. Each figure is led by a small sign in its colour;
the cache's sign is a triangle, filled while warm and hollow while cooling.

Under the buttons a dim line says what each one will do before you press it, each hint led by its
button's icon.

Buttons, in the band and in the pane:

- **Keep warm**: renews the cache now. It sends one tiny request over the conversation, so the
  API reads it back from the cache. That costs a cache read of the conversation: a small part of
  full price, not free. The toast says what the request's own numbers showed.
- **Auto**: does the same by itself just before the cache runs out. Off until you turn it
  on, and it stops after 3 renewals on an hour-long cache (12 on a five-minute one) with no
  message from you, so a forgotten session stops spending.
- **Compact**: runs `/compact`.
- **ELI5**: asks Claude to explain its last answer again in plain English. A normal message, so it uses tokens.
- **Wrap up**: asks Claude to close out the session: save at most three things worth keeping, fix notes
  that proved wrong, write the next step. Also a normal message. `/wrapup` does the same. The wording is
  `PROMPTS` in `hooks/scene.ts`.
- **Update**: shows only when a newer Claude Code is installed than the one this chat runs. It restarts
  the chat on the new version. On macOS and Linux that is Claude Code's own `/restart`. On Windows it
  opens a new window, moves the chat to the background (`/background`), restarts it there
  (`claude respawn`) and opens it in the new window. Other chats are left alone. The folder must be one
  you have trusted, or Claude Code refuses to run it in the background.

The command is `/pwbase`, with one word after it: `now` (keep warm), `auto` (auto on or
off), `big` (the full pane), `hide` (the band off or on; this one choice is remembered across sessions).

In a terminal the band is three rows tall: the Claudes, drawn as a small grid of coloured cells
(three and the fire on a wide terminal, one on a narrow one), and beside them the cache's figure
with what the Claudes say about it, the buttons, and a one-line hint of a few words a button. The
other figures (model, thinking, cost, context, week) are drawn in the status line under the
prompt, at its right end, beside whatever your own status line command prints; where that leaves
no room they go under it. They stay there when the band is hidden. Money is green, and the context and week meters run
cool to hot: each cell has its own colour, so a meter near its limit shows red at its far end.

Where something sits beside the prompt (a `/buddy` pet), its speech bubble floats over the band's
right end, so the band leaves the Claudes' own line out while it is there. In the
desktop app the scene is a picture in a small widget, and `/pwbase big` docks it with the buttons.

### pw-theme-lab

Fourteen colour themes for Claude Code, each made from one mood, and a way to make more without
picking 63 colours by hand. Install it and the themes are in `/theme`, marked as from the plugin.

To make a new one, say the mood or a colour in any session ("make me a theme: a rainy arcade at
night") or type `/pw-theme-lab:theme`. Claude writes a recipe of four values (Claude's colour, your
colour, how vivid, how crisp), a script works out every theme colour from it, and the new theme
lands in `~/.claude/themes/`, where a running session picks it up.

To try themes on the session you are in, type `/themes`. The built-in `/theme` list shows names
only, so comparing five themes means opening it five times.

One step first, and only once: the first `/themes` makes a theme called "PW Flip" that looks like
the theme you have, and asks you to pick it in `/theme`. Claude Code lets a mod switch between its
own built-in themes but not to a custom one, and it does reload a theme file that changes. So
`/themes` keeps you on that one theme and repaints its file with the colours of whichever theme you
flip to. Your other theme files are only read, never written.

After that, `/themes` puts a row above the prompt and from then on:

| You do | What happens |
|---|---|
| Press the left or right arrow key | The whole session changes to the previous or next theme at once. The list goes round at both ends |
| Type `/themes` again, or press Keep | The theme showing stays, and the row goes away |
| Type `/themes back`, or press Back | The theme that was on when you started comes back |
| Send a message | Same as Keep, so the arrow keys go back to moving the cursor |

The row names the theme and its place in the list, and shows six words in that theme's own colours
(Claude, you, good, careful, bad, quiet). It flips through Claude Code's own themes and every
theme in `~/.claude/themes/`, starting on the one PW Flip shows. A theme that only a plugin ships, with no
copy in that folder, is not in the list, and nor is `auto`. Your theme setting stays "PW Flip" the
whole time: what you keep is what that one file holds. The arrow keys are for the terminal; the row's
Previous and Next buttons do the same anywhere.

Every colour is worked out from what it means: Claude, the usage meter, you, picking, quiet text,
good, bad, careful, asking, modes, places, helpers, the rainbow. Good is a green, bad a red and
careful a yellow in every theme. Where Claude's colour or yours is itself green, red or amber, those
three step away from it in hue and lightness so they can still be told apart.

What is checked, and what is not:

- Each theme, and 12,960 recipes across every hue and both sliders end to end, must keep plain text,
  quiet text, text on every painted background, and badge text readable, and the meter visible.
- All of that is measured on a near-black terminal (`#0c0c0c`). The themes are dark themes and sit
  on your terminal's own background: on a lighter dark one, such as a blue-grey, quiet grey text is
  the first thing to fall under the usual 4.5 to 1.
- Good, bad and careful differ in lightness as well as hue, bad darkest and careful lightest. That
  helps someone who cannot tell red from green, but it is not measured for them: Claude Code's own
  daltonized themes are the better choice there.

For the maintainer, from a clone:

```
node mods/pw-theme-lab/lab/build.mjs            # check, write themes/ in the plugin, build the page
node mods/pw-theme-lab/lab/build.mjs --live     # also write them into ~/.claude/themes, reloaded as they change
node mods/pw-theme-lab/lab/build.mjs --add <recipe file or JSON>   # one new theme into ~/.claude/themes
```

Open `mods/pw-theme-lab/lab/index.html` (no server) to see a sample terminal in each mood, change a
mood with four controls, roll a random one, and hover a colour to see where it is used. The page
lists any check a mood breaks on the terminal colour picked there. The starter moods are in
`lab/recipes.mjs`.
## The parts gallery

Open `gallery/index.html` (no server) to see every part of `pw-claude-mod-base` by itself: the
little Claudes in each state, the buttons, the cache figure, the meters, the toasts, the pane and
the slash commands, each with what it is, how it works and which piece of the engine draws it.

A pretend session stays at the top of the page. Press a button anywhere and watch what it would do
in a real session. Nothing on the page talks to Claude or costs anything, and the dollar and token
figures in it are made up.

The pictures, labels and hints are drawn by the mod's own `scene.ts`, so they cannot drift from the
mod. What a press does is acted out by `gallery/page.js`. A link can press things for you:
`index.html#press:compact:warm`.

```
node gallery/build.mjs        # after a change to the mod or the gallery
```

## Use a mod

At the prompt of a Claude Code terminal session (`y` to add the marketplace, then pick a scope):

```
/plugin install pw-claude-mod-base --marketplace srfinch17/peckworks-claude-mod-lab
/plugin install pw-theme-lab --marketplace srfinch17/peckworks-claude-mod-lab
```

Or from a clone of this repo, on the machine that will run it:

```
claude plugin marketplace add <path to this folder>
claude plugin install pw-claude-mod-base@peckworks-claude-mod-lab
```

Installed this way the mod is a copy taken from the last commit. After a change: raise the version in the
mod's `plugin.json`, commit, then run `claude plugin marketplace update peckworks-claude-mod-lab` and
`claude plugin update pw-claude-mod-base@peckworks-claude-mod-lab`, and restart Claude Code.

To try one for a single session without installing:

```
claude --plugin-dir <path to this folder>/mods/pw-claude-mod-base
```

## Build a mod

Needs Node 24 or newer and Claude Code.

```
node tools/check.mjs          # type check, validate and test every mod
node tools/sheet.mjs          # draw the base mod in eight made-up states to sheet.html
node tools/try.mjs <folder>   # copy the mods into a session's hot-load folder
```

Turn the commit check on once in each clone, so nothing is committed while a mod fails:

```
git config core.hooksPath .githooks
```

`tools/check.mjs` needs the engine's type file. Claude Code writes it when the
`plugin-authoring` skill loads; the check copies the newest one into `tools/types/`.

Working with Claude in this repo: `CLAUDE.md` holds the rules, and
`.claude/skills/pw-mod-building/` holds the build loop and the traps already found.

## License

MIT. See `LICENSE`.
