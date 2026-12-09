// Shared logic: profiles, per-space defaults, and talking to herdr.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const PLUGIN_ID = 'ailio.claude-profiles';
const HOME = os.homedir();

// Where discovered profiles live: <root>/<name>/.claude, one Claude config dir each.
const PROFILES_ROOT = process.env.CLAUDE_PROFILES_ROOT || path.join(HOME, '.claude-profiles');

function expandHome(p) {
  if (!p) return p;
  if (p === '~') return HOME;
  if (p.startsWith('~/')) return path.join(HOME, p.slice(2));
  return p;
}

function herdrBin() {
  return process.env.HERDR_BIN_PATH || 'herdr';
}

// Same folder `herdr plugin config-dir ailio.claude-profiles` prints. The shell hook
// runs outside the plugin, so it cannot rely on HERDR_PLUGIN_CONFIG_DIR.
function configDir() {
  return process.env.HERDR_PLUGIN_CONFIG_DIR ||
    path.join(HOME, '.config', 'herdr', 'plugins', 'config', PLUGIN_ID);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') process.stderr.write(`${PLUGIN_ID}: cannot read ${file}: ${err.message}\n`);
    return fallback;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// Profiles come from profiles.json in the plugin config dir when it exists.
// Otherwise: Claude's own default (~/.claude) plus every <PROFILES_ROOT>/<name>/.claude.
// configDir null means Claude's default.
function discoverProfiles() {
  const list = [{ id: 'default', label: 'claude', configDir: null }];
  let names = [];
  try { names = fs.readdirSync(PROFILES_ROOT).sort(); } catch (_) { /* no profiles yet */ }
  for (const name of names) {
    const dir = path.join(PROFILES_ROOT, name, '.claude');
    if (name.startsWith('.') || !fs.existsSync(dir)) continue;
    list.push({ id: name, label: `claude - ${name}`, configDir: dir });
  }
  return list;
}

function loadProfiles() {
  const custom = readJson(path.join(configDir(), 'profiles.json'), null);
  const list = Array.isArray(custom) && custom.length ? custom : discoverProfiles();
  return list.map((p) => ({ ...p, configDir: p.configDir ? expandHome(p.configDir) : null }));
}

// defaults.json: { "global": "<profile id>", "spaces": { "<space label>": "<profile id>" } }
const defaultsFile = () => path.join(configDir(), 'defaults.json');

function loadDefaults() {
  const d = readJson(defaultsFile(), {});
  return { global: d.global || null, spaces: d.spaces || {} };
}

function saveDefaults(d) {
  writeJson(defaultsFile(), d);
}

function herdr(args) {
  const out = execFileSync(herdrBin(), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (!out.trim()) return {};
  const parsed = JSON.parse(out);
  if (parsed.error) throw new Error(parsed.error.message || JSON.stringify(parsed.error));
  return parsed.result;
}

function getWorkspace(workspaceId) {
  return herdr(['workspace', 'get', workspaceId]).workspace;
}

// Spaces are keyed by their label, so a default survives a herdr restart
// and follows the space you see in the sidebar.
function spaceKey(workspace) {
  return workspace.label || workspace.workspace_id;
}

// The profile a new session in this space should use.
function resolveProfile(profiles, defaults, workspace) {
  const byId = (id) => profiles.find((p) => p.id === id);
  return (workspace && byId(defaults.spaces[spaceKey(workspace)])) ||
    byId(defaults.global) ||
    profiles[0];
}

function setSpaceDefault(workspace, profileId) {
  const d = loadDefaults();
  if (profileId) d.spaces[spaceKey(workspace)] = profileId;
  else delete d.spaces[spaceKey(workspace)];
  saveDefaults(d);
  reportSpaceToken(workspace);
}

// Show the space's profile in the sidebar as $claude_profile.
function reportSpaceToken(workspace) {
  const profiles = loadProfiles();
  const defaults = loadDefaults();
  const explicit = profiles.find((p) => p.id === defaults.spaces[spaceKey(workspace)]);
  const args = ['workspace', 'report-metadata', workspace.workspace_id, '--source', `plugin:${PLUGIN_ID}`];
  if (explicit) args.push('--token', `claude_profile=${explicit.label}`);
  else args.push('--clear-token', 'claude_profile');
  try { herdr(args); } catch (_) { /* the sidebar token is cosmetic */ }
}

// Open Claude with a profile in a new tab (or a split beside the current pane).
function launch(profile, { workspaceId, paneId, where = 'tab' }) {
  let cwd = HOME;
  if (paneId) {
    try {
      const pane = herdr(['pane', 'get', paneId]).pane;
      cwd = pane.foreground_cwd || pane.cwd || cwd;
    } catch (_) { /* fall back to home */ }
  }
  if (profile.configDir) fs.mkdirSync(profile.configDir, { recursive: true });

  // The env reaches the new shell, so anything run there (including a later
  // `claude`) stays on this profile. The personal profile sets no
  // CLAUDE_CONFIG_DIR, which leaves Claude on ~/.claude.
  const env = ['--env', `HERDR_CLAUDE_PROFILE=${profile.id}`];
  if (profile.configDir) env.push('--env', `CLAUDE_CONFIG_DIR=${profile.configDir}`);
  let newPane;
  if (where === 'split' && paneId) {
    newPane = herdr(['pane', 'split', paneId, '--direction', 'right', '--cwd', cwd, ...env, '--focus']).pane;
  } else {
    const res = herdr(['tab', 'create', '--workspace', workspaceId, '--cwd', cwd,
      '--label', profile.label, ...env, '--focus']);
    newPane = res.root_pane;
  }
  // Typed into the user's interactive shell so their `claude` alias and flags apply.
  const cmd = profile.configDir ? 'claude' : 'unset CLAUDE_CONFIG_DIR; claude';
  herdr(['pane', 'run', newPane.pane_id, cmd]);
  return newPane;
}

module.exports = {
  PLUGIN_ID, configDir, loadProfiles, loadDefaults, saveDefaults, getWorkspace, spaceKey,
  resolveProfile, setSpaceDefault, reportSpaceToken, launch, herdr,
};
