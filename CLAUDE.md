# peckworks-claude-mod-lab

A lab for Claude Code mods. A mod is a small program that runs inside Claude Code and changes it:
a band above the prompt, a side panel, a slash command, a hook on tool calls.

## Layout

- `mods/<name>/`: one folder a mod (`.claude-plugin/plugin.json`, `hooks/`, `types/`, `tests/`).
- `mods/pw-theme-lab/`: a plugin of themes (`themes/`, written by `lab/build.mjs`, never by hand), a skill (`skills/theme/`), the lab that makes them (`lab/`), and since 0.2.0 a small mod (`hooks/`, `types/`, `tests/`): `/themes` flips through every theme with the arrow keys and shows each at once by rewriting one theme file, `~/.claude/themes/pw-flip.json`, which the person picks in `/theme` once (the engine refuses a custom theme from `$.config.set` and does not repaint on a settings.json edit). After a change to `lab/`: `node mods/pw-theme-lab/lab/build.mjs`.
- `mods/pw-claude-mod-base/`: the base mod. Copy its shape for a new one (see the skill below).
- `.claude-plugin/marketplace.json`: one entry a mod, so the repo installs as a marketplace.
- `tools/check.mjs`: type check + `claude plugin validate` + `claude plugin test`, every mod.
- `gallery/`: the parts gallery, a page that runs the base mod's own `scene.ts` beside a pretend session. `page.js` acts out what a press does, with words copied from `register.tsx`: change one, change the other. After a change to either: `node gallery/build.mjs`, then open `gallery/index.html`.
- `tools/sheet.mjs`: draws the base mod in made-up states to `sheet.html` (open it, no server).
- `tools/try.mjs`: copies the mods into a session's hot-load folder.
- `.githooks/pre-commit`: runs the check before every commit (`git config core.hooksPath .githooks`, once a clone).
- `.claude/skills/pw-mod-building/`: the lab's own build loop and the traps already paid for.

## How to work here

1. Load the bundled `plugin-authoring` skill first (it holds the API and writes the engine's types),
   then read `.claude/skills/pw-mod-building/SKILL.md`.
2. Edit mods in THIS repo only. The copy under `~/.claude/dev-mods/` is a throwaway.
3. Before saying a mod works: `node tools/check.mjs`, then look at the picture
   (`node tools/sheet.mjs`), then load it (`node tools/try.mjs <session mods folder>`).
   Passing checks prove the code is legal, not that it shows: only the maintainer seeing it
   in the app or terminal settles that.

## Rules

- Docs follow code, same change: a new or changed mod updates its README section and its
  `marketplace.json` entry in the same commit.
- No real names, employer names, machine names or home paths in any file here. Say "the maintainer".
- No em dashes in prose. Code is left as it is.
- A mod never spends the person's tokens without saying so: anything that sends a model request
  (a cache keep-warm ping, for one) is off until asked for, capped, and says what it cost.
- Pushing, publishing or making the repo public is the maintainer's call, asked each time.
