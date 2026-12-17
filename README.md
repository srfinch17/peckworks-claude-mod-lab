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

## The theme lab

`theme-lab/` turns one colour or one mood into a whole Claude Code colour theme. A recipe is four
values (Claude's colour, your colour, how vivid, how crisp); `derive.mjs` works out every theme
colour from it by what the colour means: Claude, you, quiet text, good, bad, careful, asking, modes,
places, helpers, the rainbow. Good stays green, bad stays red and careful stays amber in every theme.

```nnode theme-lab/build.mjs                     # check every mood, write the themes, build the page
node theme-lab/build.mjs --no-install        # check and build the page only
node theme-lab/build.mjs --add '<recipe>'    # also save a recipe copied from the page
```

The themes go to `~/.claude/themes/` as `pw-<name>.json` and show in `/theme`. Open
`theme-lab/index.html` (no server) to see a sample terminal in each mood, change a mood with four
controls, and hover a colour to see where it is used. The starter moods are in `recipes.mjs`.

## Use a mod

At the prompt of a Claude Code terminal session (`y` to add the marketplace, then pick a scope):

```
/plugin install pw-claude-mod-base --marketplace srfinch17/peckworks-claude-mod-lab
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
