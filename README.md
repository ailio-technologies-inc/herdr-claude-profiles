# herdr-claude-profiles

A [herdr](https://herdr.dev) plugin for people who run more than one Claude Code account, such as personal and work. You choose which profile a new Claude session uses, and each herdr space can have its own default.

A profile is a Claude Code config directory, the folder `CLAUDE_CONFIG_DIR` points at. Each one has its own login, settings, history and memory.

## What it adds

| Action | What it does |
| --- | --- |
| **Claude: new session (pick profile)** | A popup lists your profiles with the space default selected. `enter` opens Claude in a new tab, `s` opens it in a split to the right, `d` makes the profile this space's default and `g` makes it the global default. |
| **Claude: new session (space default)** | Opens Claude in a new tab with this space's default profile, without asking. |
| **Claude: set this space's default profile** | Sets this space's default, or clears it so the global default applies. |

It also adds two things outside the actions:

- **Plain `claude` follows the space.** This needs the optional shell hook below. With it, typing `claude` in any pane of a space starts it on that space's default profile.
- **Sidebar token.** A space with its own default shows it as `$claude_profile`, which you can add to your sidebar rows.

A tab the plugin opens keeps `CLAUDE_CONFIG_DIR` set, so if you restart `claude` in that tab it stays on the same profile.

## Install

```sh
herdr plugin install ailio-technologies-inc/herdr-claude-profiles
```

To work on the plugin itself, link a clone instead: `herdr plugin link /path/to/herdr-claude-profiles`.

You need `node` on your login shell's `PATH`. The plugin has no dependencies.

### Keybindings

herdr has no command palette, so bind the actions in `~/.config/herdr/config.toml`:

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

Then reload with `prefix+shift+r`. You can also run an action directly: `herdr plugin action invoke new --plugin ailio.claude-profiles`.

### Shell hook (optional)

When herdr starts, the plugin writes its hook to the plugin config folder. Source it from `~/.zshrc` or `~/.bashrc`:

```sh
[ -f "$HOME/.config/herdr/plugins/config/ailio.claude-profiles/claude-profiles.sh" ] && \
  . "$HOME/.config/herdr/plugins/config/ailio.claude-profiles/claude-profiles.sh"
```

The hook only changes `claude` inside herdr, and only when nothing else has picked a profile. If `CLAUDE_CONFIG_DIR` is already set, the hook leaves it alone, and so do tabs the plugin opened. Your own aliases, such as `alias claude='claude --dangerously-skip-permissions'`, keep working.

The server's environment counts too. If you started the herdr server from a shell that already had `CLAUDE_CONFIG_DIR` set, every pane inherits it and the hook leaves it in place.

## Profiles

When you don't configure any profiles, the plugin builds the list itself. It starts with `claude`, Claude's own `~/.claude`. Then it adds one profile for each `~/.claude-profiles/<name>/.claude` folder, labelled `claude - <name>`. To look in a different folder, set `CLAUDE_PROFILES_ROOT`.

To set your own labels and paths, write a `profiles.json` in the plugin config folder. `herdr plugin config-dir ailio.claude-profiles` prints where that folder is:

```json
[
  { "id": "personal", "label": "claude", "configDir": null },
  { "id": "work", "label": "claude - Work", "configDir": "~/.claude-profiles/work/.claude" },
  { "id": "client", "label": "claude - Client", "configDir": "~/.claude-profiles/client/.claude" }
]
```

A profile with `"configDir": null` uses Claude's default `~/.claude`. If a profile's folder doesn't exist yet, the plugin creates it the first time you use the profile, and Claude walks you through logging in.

To add a new profile, make its folder, for example `mkdir -p ~/.claude-profiles/client/.claude`. If you use `profiles.json`, add an entry there too. A shell shortcut also helps:

```sh
cc() { env CLAUDE_CONFIG_DIR="$HOME/.claude-profiles/client/.claude" claude "$@"; }
```

## Defaults

Defaults are saved in `defaults.json` in the same folder:

```json
{ "global": "personal", "spaces": { "acme-api": "work" } }
```

The profile for a space is chosen in this order:

1. The space's own default.
2. The global default.
3. The first profile in the list.

Spaces are matched by their label. A default therefore survives a herdr restart, but it doesn't follow a space you rename.

## Command line

`bin/claude-profiles.js` is what the actions and the hook run. You can also run it yourself:

```
node bin/claude-profiles.js list                 # id, label, config dir
node bin/claude-profiles.js resolve [space id]   # the profile a space would use
```

## License

MIT
