---
name: pw-mod-building
description: Use when making, changing, checking or loading a Claude Code mod in this lab (a band, pane, widget, slash command or hook under mods/), when a mod passes its checks but draws nothing, or when starting a new mod from pw-claude-mod-base.
---

# Building mods in this lab

The bundled `plugin-authoring` skill is the API reference. Load it first: it also writes the
engine's type file that `tools/check.mjs` needs. This skill is the lab's own loop and the traps
that each cost a round once.

## The loop

1. **Edit in the repo**, `mods/<name>/`. Never in `~/.claude/dev-mods/`.
2. **Check**: `node tools/check.mjs [name]`. It runs, in order of cheapness: the type check,
   `claude plugin validate`, `claude plugin test`. All three, every time; the validator refuses
   things the type checker accepts.
3. **Look**: `node tools/sheet.mjs`, open `sheet.html`. For anything judged by eye, look at the
   picture yourself before the maintainer does.
4. **Load**: `node tools/try.mjs <session mods folder>` (the folder `plugin-authoring` names
   under WHERE TO WRITE IT). The mod reloads when the turn ends.
5. **Say what was and was not seen.** "Checks pass" and "I saw the sheet" are yours to say.
   "It shows and moves in the app" is the maintainer's.

## A new mod

Copy the shape of `mods/pw-claude-mod-base/`, not its content:

- `hooks/scene.ts`: pure. Facts in, a Scene out, a picture out. No `$`, time as an argument.
  This is what the tests and the sheet import.
- `hooks/register.tsx`: every `$` call lives here. Timers, hooks, buttons.
- `types/index.d.ts`: the contract: each `$.state` value, declared under the mod's name.
- `tests/*.test.tsx`: pure tests for the scene, plus one draw test a band or pane, on
  `terminal` and `desktop`.

Then add the mod to `.claude-plugin/marketplace.json` and give it a README section.

## Traps (each one was hit)

**The validator**
- An `atom({ plugin, key })` reference needs string literals. A constant for the name is refused.
- A helper that takes `$` must be a top-level `function`, not one declared inside `register`,
  and not an arrow function in another file. Keep `$` in `register.tsx`.
- A types contract exports types only. A name starting `claude-` is reserved.
- `turn.step` streams: its hook is `async function* ($, e, next) { ...; return yield* next(e) }`.
  A plain function that returns `next(e)` is a type error.

**Surfaces**
- `$.prompt.submit` is refused inside a `command.run` hook (it would wait on itself). Answer the command,
  then send from `$.clock.after`. A button's press may send directly.
- Text colours take hex strings (`color="#3ddc84"`) on the terminal and the desktop app alike. Keep one
  palette in `scene.ts` and give the band coloured runs from it, so the band and the picture agree.
- A terminal draws no SVG. Pixels there are ONE `Raster` (cells: base64 of little-endian u32
  triplets `[glyph, foreground, background]`), repainted with `$.ui.blit`. Half blocks (`▀`, `▄`)
  give two square pixels a cell. A pixel that is off takes `0x01000000`, the terminal's own colour.
- `Raster` is terminal only; `Svg` and `$.theme.set` are for the apps. Branch on `e.surface`.
- The desktop app sends every `UserMessage` with `isExpanded: true`. Do not step aside on it there.
- A pane the mod opens unasked seats only on a wide terminal. Give every pane a command.
- A band keeps its height only if every row is bounded: `wrap="truncate-end"` on long Text, and
  drop a whole column under a width (`e.props.bodyColumns`) instead of letting it wrap.

**Time**
- Work that outlives a hook goes on `$.clock.after` or `$.clock.every`, never a loose promise.
- `session.end` fires on `/clear` with no `session.start` after it: never stop a timer there.
  Start timers once behind a module flag; a reload stops the old ones by itself.
- `turn.start`, `turn.complete` and `tool.call` fire for helper agents too. Return `next(e)` at
  once when `e.agentId` is set.
- A turn the person stops never raises `turn.complete`. `session.state` going `idle` is the signal.

**Figures**
- `$.session.usage()` gives `context`, `cost` (an estimate: label it), `rateLimits` (guard a
  missing window) and `promptCache` (`expiresAt`, `ttl`, `recacheTokens`). `session.measure`
  fires when one moves. Do not rebuild the cache clock from `turn.complete`.
- The thinking level is only on a request: read `e.effort` in `turn.step`. Unknown before the first.
- A keep-warm ping is `$.model.fork` with no `effort` named. Read its own usage to say whether it
  renewed the cache (`cache_read_input_tokens`) or rewrote it at full price
  (`cache_creation_input_tokens`). Write no price multiplier into a mod.

**Pictures**
- Let the SVG animate itself with CSS. Store a new picture only when its words change.
- A long change (a fire burning down) is ONE animation as long as the thing lasts, started
  part-way in with a negative `animation-delay`, rounded to the same step as the words.
- A draw test that passes proves the tree is legal, not that it shows. Seed the state the real
  surface sends.

**Tests**
- The risky part of a mod is what spends tokens or runs on a timer. Test it with `mock.clock(on)`:
  `tests/auto.test.tsx` in the base mod is the pattern (a fake engine beneath the mod, time moved by hand).
- `clock.advance` refuses more than 10,000 timer ticks in one move, and a test has 5 seconds. A fast
  animation timer breaks both: start it from the render hook that needs it, not at session start.
- In a test, `$.command.run` wants the engine's full input. Pass the command and its word, cast `as never`.
- A test hook that throws is skipped, and the call then fails with "no implementation for ...".
  That is how to make a `$` call reject.
- Draw every frame of an animation in a test (a loop over the frame number), not frame 0 alone.

**The machine**
- Chain a commit after the check with `&&`, never `;`. The pre-commit hook is the guard for this.
- A shell command whose text holds a recursive delete is blocked here even inside a string.
  Write such a script to a file and run the file. Leave scratch folders alone.
- A mod's stored state outlives its code. When an option goes away, accept the old value in the
  render hook as well as migrating it.
