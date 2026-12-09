# Claude profiles

A dialog that starts Claude Code on one of several accounts (config folders) and lets each space choose the account its sessions start on. The Herdr + menu gets one entry per profile, and its existing Claude Code entry starts on the space's default.

![Claude profiles](preview.png)

## What you see

A dialog 560 px wide and 430 px tall, using the theme's `popover` background.

At the top on the left is the Claude icon (`icons/claude.svg`, 20 px). Beside it are three view buttons, "New session", "Space defaults" and "Profiles", in 13 px text. The current view is semibold on a `raised` background and the other is `dim`. Under them, in 11.5 px `dim` text, sits a 7 px dot in the space's colour (from shared `space.colors`), the space name, a middle dot and "starts on <profile>".

The New session view has one row per profile. Each row is 44 px tall with 7 px corners. On the left is a 22 px Claude icon with a coloured badge in its lower right corner. Next comes "Claude Code · <name>" in 13 px `foreground` text with the folder below it in 11 px `dim` text, shortened to `~`. On the right are the row's number (1 to 9) and a star button. The selected row has a `selected` background. The space's default row carries an outlined "this space" pill in `accent` and a filled star. When the global default isn't the space's, its row shows a `dim` "default" pill.

The Space defaults view has one row per space on this computer, after a first row called "Everywhere else". Each row shows the space's colour dot, its name in a 118 px column, then one 24 px chip per profile. Space rows start with an extra chip, "Default (<global profile>)". The chosen chip is filled with `accent` and `accent_foreground`, and the others sit on `raised` with `muted` text.

The Profiles view has one row per profile: icon, name, folder and extra args in `dim`, with "Edit" and "Remove" buttons on `raised` (no Remove when only one profile is left). Edit swaps the row for an inline editor on a `raised` card: "Edit <name>" heading, then Name, Folder and Extra args fields (placeholder "e.g. --model opus"), a `dim` note and Cancel and Save buttons. Save is filled with `accent`. A last row reads "+ Add profile".

Below a 1 px `border` line, the footer shows key hints (small keycaps on `raised`) and an "Open file" button on the right. Errors appear above the hints in `blocked`.

Badge colours, by profile position: `#8b7cf6`, `#5b8def`, `#22a99a`, `#e3814f`, `#3fae6a`, `#d9649a`, then round again.

## How it behaves

- New session: ↑/↓ or j/k move the selection, which starts on the profile this space would use. Enter opens a new tab named after the profile, running `claude-profile run <id>`. Shift+Enter or Alt+Enter splits right instead. 1 to 9 start that profile at once. D makes the selected profile this space's default, or clears it if it already is. G makes it the global default. Clicking a row starts it, and clicking its star sets or clears the space's default without starting anything.
- Space defaults: ↑/↓ pick a row and ←/→ step through its choices. Clicking a chip saves it straight away.
- Profiles: N or A adds a profile. While a field has focus, keys go to it and Esc cancels the edit. Saving a new profile makes its id from the name, made unique, and its folder `~/.claude-profiles/<id>/.claude` when left empty. It runs `claude-profile put` and then reloads, which also resyncs `programs.json`. Remove runs `claude-profile remove`, which drops defaults that point at the profile.
- Tab and Shift+Tab switch views. Esc closes the dialog. Opened as a tab (the second palette entry), the dialog stays open after it starts a session.
- Spaces on another machine get no star and no default, and the footer says why.
- On open, outside `herdr-app check`, the mod rewrites its own entries in `programs.json`. It removes every `claude-profile-*` key, adds one per profile and points `claude.run` at the launcher. Other keys in the file stay as they are. If the file isn't valid JSON, the mod leaves it alone and says so.

## Built from

- `mods/claude-profiles/main.js`: one `View`. It is opened by `mod.open` as a dialog (set in `mod.json`'s `overlay`) or by `tab.new {mod, props: {view: "spaces" | "profiles"}}`.
- `mod.json` palette entries: "New Claude session…" (`mod.open`) and "Claude profiles: space defaults" and "Claude profiles: edit profiles" (both `tab.new`).
- `herdr` functions: `spaces`, `run` (`tab.new`, `pane.split`), `exec`, `theme`, `props`, `closeOverlay`, `appHome`, `home`, `shared`, `readTextFile`, `writeTextFile`, `checking`.
- `claude-profile`, a POSIX sh script next to `main.js` that does the work: `list`, `defaults`, `set KEY ID`, `put ID LABEL [DIR [ARGS]]`, `remove ID` and `run [ID]`. Profiles come from `~/.config/claude-profiles/profiles` (`id | label | folder | extra args`). Without that file, it uses `~/.claude` plus each `~/.claude-profiles/<name>/.claude`. Defaults are tab-separated `key id` lines in `~/.config/claude-profiles/defaults`, with keys `global`, `app:<space id>` or `tui:<label>`. `run` with no id reads the terminal's `herdr.space` label through `hc get $HC_TERMINAL_ID --json`.
- Art: `icons/p0.svg` to `p5.svg` are the Claude Code glyph, masked by a 6.2 px circle, with a 4.6 px badge circle at (19, 18) in the colours above.

## Watch out

- Herdr's menu orders its agents itself, most picked first, so profile entries can't be moved to the top. An empty `claude.run` doesn't hide the built-in entry, because Herdr falls back to `["claude"]`.
- `knownAgents()` caches for up to a minute. After the first sync, the menu can show the old Claude Code command for a while.
- The menu launcher doesn't expand aliases, so flags people normally add with an alias go in the profile's extra-args column.
- `"transparent"` is not a colour. Use `#00000000`.
- A popup over the window doesn't close when you run `overlay.close --id`. Use `overlay.close` with no id.
- Herdr's Settings window has hard-coded sections and is rewritten on every start, so the mod's settings live in its own Profiles view.
- In `sh`, `read` with a tab `IFS` collapses empty fields, so an empty folder column shifts the args into it. Parse the profiles file with `awk -F'|'`.
- A first argument to `run` that starts with `-` is a claude flag, not a profile id.
- `exec` runs for real during `herdr-app check`, so the `programs.json` write is guarded with `checking()`.

## Done when

- `herdr-app check mods/claude-profiles` passes.
- With three profiles, `programs.json` holds three `claude-profile-*` entries, and `claude.run` is `[<mod>/claude-profile, "run"]`.
- The + menu lists "Claude Code · <name>" for each profile, with badged icons.
- Pressing D on a profile shows "this space" on it, and `claude-profile defaults` prints `app:<space id>	<id>`.
- Choosing "Claude Code" from the + menu in that space starts `claude` with `CLAUDE_CONFIG_DIR` set to that profile's folder.
- Adding a profile in the Profiles view writes a line to the profiles file, creates its folder and adds a menu entry. Removing it takes both away.
