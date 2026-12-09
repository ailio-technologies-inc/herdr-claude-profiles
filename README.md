# herdr-claude-profiles

If you have more than one Claude Code account, say a personal one and one for work, this lets [Herdr](https://herdr.dev) start each session on the right one. Every Herdr space can have its own default, so a work project opens Claude on the work account without you thinking about it.

A profile is a Claude Code config folder, the one `CLAUDE_CONFIG_DIR` points at. Each folder keeps its own login, settings, history and memory.

<p align="center"><img src="screenshots/new-session.png" width="560" alt="The New session dialog: three profiles, with Work starred as this space's default"></p>

There are two parts. One is a mod for the Herdr desktop app. The other is a plugin for herdr in the terminal. Both use the same profiles and defaults, and both run on plain `sh`. Neither needs Node.

## The Herdr app

Install it with:

```sh
git clone https://github.com/ailio-technologies-inc/herdr-claude-profiles
sh herdr-claude-profiles/install.sh
```

The script copies the mod to `~/.config/herdr-app/mods/claude-profiles` and opens it once. Opening it writes your profiles into `programs.json`, which changes the + menu in the tab bar in two ways:

- Each profile gets its own entry, such as "Claude Code · Work".
- The existing "Claude Code" entry starts on the space's default profile.

<p align="center"><img src="screenshots/plus-menu.png" width="300" alt="Herdr's + menu with Claude Code · Client, Personal and Work entries"></p>

Herdr decides the order of that menu, so the profile entries sit with the other agents rather than at the top.

The dialog opens from the command palette (⌘⇧P, then "New Claude session"), or from a key if you bind one in `keys.json`:

```json
"cmd-shift-n": "mod.open:claude-profiles"
```

It has three views, and Tab switches between them.

The New session view lists your profiles. Enter opens Claude in a new tab, Shift+Enter opens it in a split, and 1 to 9 start a profile straight away. Click the star, or press D, to make a profile this space's default.

The Space defaults view lists every space on this computer, with one row for everywhere else. Click a profile to make it that space's default. "Default" means the space uses the everywhere-else choice. With the keyboard, ↑ and ↓ pick a row and ← and → change it. The palette entry "Claude profiles: space defaults" opens this view in a tab.

<p align="center"><img src="screenshots/space-defaults.png" width="560" alt="The Space defaults view: a row per space, each with a chip per profile"></p>

The Profiles view is where you add, rename and remove profiles. Each profile has a name, a folder and optional extra arguments for `claude`. Leave the folder empty on a new profile and it gets `~/.claude-profiles/<name>/.claude`. Press N to add one. "Open file" opens the profiles file in your editor if you'd rather type. The palette entry "Claude profiles: edit profiles" opens this view in a tab.

<p align="center"><img src="screenshots/profiles.png" width="560" alt="The Profiles view, editing a profile's name, folder and extra args"></p>

Herdr's own Settings window has a fixed list of sections, and a mod can't add one, so this view is where the mod's settings live.

Spaces are matched by their id, so a default stays put when you rename a space. Defaults only apply to spaces on this computer.

## herdr in the terminal

```sh
herdr plugin install ailio-technologies-inc/herdr-claude-profiles
```

This adds three actions. Bind them in `~/.config/herdr/config.toml`:

```toml
[[keys.command]]
key = "prefix+a"
type = "plugin_action"
command = "ailio.claude-profiles.new"
description = "new Claude session (pick profile)"

[[keys.command]]
key = "prefix+alt+a"
type = "plugin_action"
command = "ailio.claude-profiles.new-default"
description = "new Claude session (space default)"

[[keys.command]]
key = "prefix+shift+a"
type = "plugin_action"
command = "ailio.claude-profiles.set-default"
description = "set space Claude profile"
```

<p align="center"><img src="screenshots/terminal-picker.png" width="500" alt="The terminal picker listing three profiles, Work marked as this space's default"></p>

`new` opens a picker. Enter starts Claude in a new tab, `s` starts it in a split, `d` makes the highlighted profile this space's default and `g` makes it the default everywhere. `new-default` skips the picker and uses the space's default. `set-default` opens the picker just for choosing the default, and `c` clears it.

herdr in the terminal names spaces by label, so here a default follows the space's name. Renaming a space loses its default.

## Profiles

With no configuration, the list is Claude's own `~/.claude` plus one profile for each `~/.claude-profiles/<name>/.claude` folder. Set `CLAUDE_PROFILES_ROOT` to look somewhere else.

Once you add or edit a profile in the dialog, the list lives in `~/.config/claude-profiles/profiles`, and you can edit that file by hand too. Each line is one profile:

```
# id | label | folder (empty: ~/.claude) | extra args
personal | claude | | --dangerously-skip-permissions
work | claude - Work | ~/.claude-profiles/work/.claude
client | claude - Client | ~/.claude-profiles/client/.claude
```

The menu shows the part of the label after " - ", so `claude - Work` appears as "Claude Code · Work". A label without " - " uses the id instead. The extra args go to `claude` when the plugin, the mod or the menu starts it. Herdr's menu doesn't expand shell aliases, so flags you normally add with an alias belong here.

Without the dialog, add a profile with `claude-profile put client "claude - Client"`, which also creates its folder. Claude asks you to log in the first time it starts on a new folder.

Defaults live in `~/.config/claude-profiles/defaults`. The mod and the plugin write it, so you don't need to edit it by hand.

## Plain `claude` in a terminal

Add this to `~/.zshrc` or `~/.bashrc` and typing `claude` in any Herdr terminal starts it on that space's profile:

```sh
[ -x "$HOME/.config/herdr-app/mods/claude-profiles/claude-profile" ] && \
  eval "$("$HOME/.config/herdr-app/mods/claude-profiles/claude-profile" hook)"
```

It only acts inside Herdr, and only when nothing has chosen a profile yet. If `CLAUDE_CONFIG_DIR` is already set, the hook leaves it alone, so `CLAUDE_CONFIG_DIR=… claude` and your own shortcut functions still work. Aliases such as `alias claude='claude --dangerously-skip-permissions'` keep working too.

One catch: a terminal inherits its environment from whatever started Herdr. If Herdr was started from a shell that already had `CLAUDE_CONFIG_DIR` set, every terminal has it, and the hook treats that as your choice.

## `claude-profile`

Everything above goes through one POSIX `sh` script, `mods/claude-profiles/claude-profile`. You can use it directly:

```
claude-profile list              id, label, folder and extra args
claude-profile run [ID]          start claude on ID, or on this space's default
claude-profile current           the profile this terminal's space would use
claude-profile set KEY ID        save a default (KEY: global, app:<space id> or tui:<label>)
claude-profile defaults          every saved default
claude-profile put ID LABEL [DIR [ARGS]]
                                 add or change a profile
claude-profile remove ID         remove a profile and any defaults that use it
claude-profile hook              the shell code for plain `claude`
```

## Uninstalling

Delete `~/.config/herdr-app/mods/claude-profiles`, then open `~/.config/herdr-app/programs.json` and remove the `claude-profile-*` entries and the `claude` entry's `run`. The mod sets that `run` to its own launcher, so if you had your own `claude.run` before installing, put it back here. Remove the hook line from your shell config, and `~/.config/claude-profiles` if you don't want your profiles and defaults kept.

For the terminal plugin, run `herdr plugin uninstall ailio.claude-profiles` and drop its keys from `config.toml`.

## License

MIT
