#!/usr/bin/env node
// Popup picker. Mode comes from PICKER_MODE: "new" (start a session) or "default" (set the space default).
'use strict';

const core = require('./lib/core');

const mode = process.env.PICKER_MODE === 'default' ? 'default' : 'new';
const ctx = (() => { try { return JSON.parse(process.env.HERDR_PLUGIN_CONTEXT_JSON || '{}'); } catch (_) { return {}; } })();
const workspaceId = process.env.PICKER_WORKSPACE_ID || ctx.workspace_id || process.env.HERDR_WORKSPACE_ID;
const paneId = process.env.PICKER_PANE_ID || ctx.focused_pane_id || process.env.HERDR_PANE_ID;

const profiles = core.loadProfiles();
let workspace = null;
try { if (workspaceId) workspace = core.getWorkspace(workspaceId); } catch (_) { /* no space info */ }

const defaults = core.loadDefaults();
const spaceDefaultId = () => (workspace ? defaults.spaces[core.spaceKey(workspace)] : null);
const current = core.resolveProfile(profiles, defaults, workspace);

// In "default" mode the last row clears the space's default.
const rows = profiles.map((p) => ({ profile: p }));
if (mode === 'default') rows.push({ clear: true });
let sel = Math.max(0, rows.findIndex((r) => r.profile && r.profile.id === current.id));
let message = '';

const out = process.stdout;
const esc = (s) => `\x1b[${s}`;
const bold = (s) => `\x1b[1m${s}\x1b[22m`;
const dim = (s) => `\x1b[2m${s}\x1b[22m`;
const tilde = (p) => (p ? p.replace(require('os').homedir(), '~') : '~/.claude (default)');

function render() {
  const lines = [];
  const space = workspace ? core.spaceKey(workspace) : 'no space';
  lines.push(bold(mode === 'new' ? ' New Claude session' : ' Default Claude profile for this space'));
  lines.push(dim(` space: ${space}`));
  lines.push('');
  rows.forEach((r, i) => {
    const pointer = i === sel ? '\x1b[36m›\x1b[39m' : ' ';
    if (r.clear) {
      lines.push(` ${pointer} ${i + 1}. ${dim('no space default (use the global default)')}`);
      return;
    }
    const p = r.profile;
    const tags = [];
    if (p.id === spaceDefaultId()) tags.push('space default');
    if (p.id === defaults.global) tags.push('global default');
    const label = i === sel ? bold(p.label) : p.label;
    lines.push(` ${pointer} ${i + 1}. ${label}${tags.length ? '  \x1b[33m[' + tags.join(', ') + ']\x1b[39m' : ''}`);
    lines.push(`      ${dim(tilde(p.configDir))}`);
  });
  lines.push('');
  if (mode === 'new') {
    lines.push(dim(' enter new tab · s split right · d set as space default'));
    lines.push(dim(' g set as global default · esc cancel'));
  } else {
    lines.push(dim(' enter set space default · g set global default · esc cancel'));
  }
  if (message) lines.push('', ` ${message}`);
  out.write(esc('2J') + esc('H') + lines.join('\r\n'));
}

function quit(code) {
  out.write(esc('?25h'));
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.exit(code);
}

function fail(err) {
  message = `\x1b[31m${err.message}\x1b[39m`;
  render();
}

function onKey(key) {
  const row = rows[sel];
  if (key === '\x1b' || key === 'q' || key === '\x03') return quit(0);
  if (key === '\x1b[A' || key === 'k') sel = (sel - 1 + rows.length) % rows.length;
  else if (key === '\x1b[B' || key === 'j' || key === '\t') sel = (sel + 1) % rows.length;
  else if (/^[1-9]$/.test(key) && Number(key) <= rows.length) sel = Number(key) - 1;
  else if (key === 'g' && row.profile) {
    const d = core.loadDefaults();
    d.global = row.profile.id;
    core.saveDefaults(d);
    defaults.global = row.profile.id;
    message = `global default: ${row.profile.label}`;
  } else if ((key === 'd' && mode === 'new') || (key === '\r' && mode === 'default')) {
    if (!workspace) { message = 'no space to set a default for'; return render(); }
    try {
      core.setSpaceDefault(workspace, row.clear ? null : row.profile.id);
    } catch (err) { return fail(err); }
    if (mode === 'default') return quit(0);
    message = `space default: ${row.profile.label}`;
    // Re-read so the tag moves.
    defaults.spaces = core.loadDefaults().spaces;
    render();
    return;
  } else if ((key === '\r' || key === 's') && mode === 'new') {
    try {
      core.launch(row.profile, { workspaceId, paneId, where: key === 's' ? 'split' : 'tab' });
    } catch (err) { return fail(err); }
    return quit(0);
  }
  render();
}

if (!process.stdin.isTTY) {
  process.stderr.write('picker.js needs a terminal\n');
  process.exit(1);
}
process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
out.write(esc('?25l'));
render();
process.stdin.on('data', (chunk) => {
  // Arrow keys arrive as one escape sequence; other input can arrive batched.
  const keys = chunk.match(/\x1b\[[A-D]|[\s\S]/g) || [];
  keys.forEach(onKey);
});
