#!/usr/bin/env node
// Entry point for plugin actions, hooks and the shell wrapper.
//   open-picker <new|default>  open the popup picker for the calling space
//   new-default                start a session with the space's default, no picker
//   startup                    install the shell hook and sync sidebar tokens
//   sync-tokens                show each space's profile in the sidebar ($claude_profile)
//   resolve [workspace_id]     print `<profile id>\t<config dir>` for a space (shell wrapper)
//   list                       print the profiles
'use strict';

const fs = require('fs');
const path = require('path');
const core = require('../lib/core');

function ctx() {
  try { return JSON.parse(process.env.HERDR_PLUGIN_CONTEXT_JSON || '{}'); } catch (_) { return {}; }
}
function workspaceId() {
  const c = ctx();
  return c.workspace_id || process.env.HERDR_WORKSPACE_ID || process.env.HERDR_ACTIVE_WORKSPACE_ID;
}
function paneId() {
  const c = ctx();
  return c.focused_pane_id || process.env.HERDR_PANE_ID || process.env.HERDR_ACTIVE_PANE_ID;
}

const [cmd, arg] = process.argv.slice(2);

switch (cmd) {
  case 'open-picker': {
    const ws = workspaceId();
    const args = ['plugin', 'pane', 'open', '--plugin', core.PLUGIN_ID, '--entrypoint', 'picker',
      '--env', `PICKER_MODE=${arg === 'default' ? 'default' : 'new'}`];
    // Popups always open over the active pane, so the space travels in the env.
    if (ws) args.push('--env', `PICKER_WORKSPACE_ID=${ws}`);
    const pane = paneId();
    if (pane) args.push('--env', `PICKER_PANE_ID=${pane}`);
    core.herdr(args);
    break;
  }
  case 'new-default': {
    const ws = workspaceId();
    const workspace = ws ? core.getWorkspace(ws) : null;
    const profile = core.resolveProfile(core.loadProfiles(), core.loadDefaults(), workspace);
    core.launch(profile, { workspaceId: ws, paneId: paneId() });
    break;
  }
  case 'startup': {
    // Copy the shell hook to the config dir, a path that does not move between installs.
    const root = path.resolve(__dirname, '..');
    const src = fs.readFileSync(path.join(root, 'shell', 'claude-profiles.sh'), 'utf8');
    const dest = path.join(core.configDir(), 'claude-profiles.sh');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, src.replace('@CLI@', path.join(root, 'bin', 'claude-profiles.js')));
    core.herdr(['workspace', 'list']).workspaces.forEach(core.reportSpaceToken);
    break;
  }
  case 'sync-tokens': {
    const one = process.env.HERDR_PLUGIN_EVENT_JSON && (() => {
      try {
        const e = JSON.parse(process.env.HERDR_PLUGIN_EVENT_JSON);
        return (e.workspace && e.workspace.workspace_id) || e.workspace_id;
      } catch (_) { return null; }
    })();
    const list = core.herdr(['workspace', 'list']).workspaces;
    list.filter((w) => !one || w.workspace_id === one).forEach(core.reportSpaceToken);
    break;
  }
  case 'resolve': {
    const ws = arg || process.env.HERDR_WORKSPACE_ID;
    let workspace = null;
    try { if (ws) workspace = core.getWorkspace(ws); } catch (_) { /* not in herdr */ }
    const p = core.resolveProfile(core.loadProfiles(), core.loadDefaults(), workspace);
    process.stdout.write(`${p.id}\t${p.configDir || ''}\n`);
    break;
  }
  case 'list': {
    core.loadProfiles().forEach((p) => process.stdout.write(`${p.id}\t${p.label}\t${p.configDir || '~/.claude'}\n`));
    break;
  }
  default:
    process.stderr.write(`usage: ${path.basename(process.argv[1])} open-picker <new|default> | new-default | startup | sync-tokens | resolve [workspace_id] | list\n`);
    process.exit(2);
}
