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
| Context | how full the context window is, as a meter and a percentage |
| Cost | the engine's estimate for the session at list price. Not a bill |
| Cache | warm, cooling (the last fifth of its life), cold, or in use, with the time left |
| The Claudes | bob when all is well, run while a turn runs, cheer when the fire is fed, shiver as it cools, freeze when it is out. They also have opinions |

Buttons, in the band and in the pane:

- **Toss a log**: renews the cache now. It sends one tiny request over the conversation, so the
  API reads it back from the cache. That costs a cache read of the conversation: a small part of
  full price, not free. The toast says what the request's own numbers showed.
- **Auto feed**: does the same by itself just before the cache runs out. Off until you turn it
  on, and it stops after 3 renewals on an hour-long cache (12 on a five-minute one) with no
  message from you, so a forgotten session stops spending.
- **Compact**: runs `/compact`.

The command is `/pwbase`, with one word after it: `now` (toss a log), `auto` (auto feed on or
off), `big` (the full pane), `hide` (the band off or on).

In a terminal the Claudes are drawn as a small grid of coloured cells beside three lines of
figures (three Claudes and the fire on a wide terminal, one Claude on a narrow one). In the
desktop app the scene is a picture in a small widget, and `/pwbase big` docks it with the buttons.

## Use a mod

From a clone of this repo, on the machine that will run it:

```
claude plugin marketplace add <path to this folder>
claude plugin install pw-claude-mod-base@peckworks-claude-mod-lab
```

Installed this way the mod is read from this folder, so an edit here shows after `/reload-plugins`.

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

`tools/check.mjs` needs the engine's type file. Claude Code writes it when the
`plugin-authoring` skill loads; the check copies the newest one into `tools/types/`.

Working with Claude in this repo: `CLAUDE.md` holds the rules, and
`.claude/skills/pw-mod-building/` holds the build loop and the traps already found.

## License

MIT. See `LICENSE`.
