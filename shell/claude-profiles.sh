# herdr claude-profiles shell hook (zsh or bash).
# Inside a herdr space, plain `claude` starts on that space's default profile.
# An explicit CLAUDE_CONFIG_DIR (or a tab the plugin opened) wins.
# The plugin copies this file to its config dir on startup, with the line below filled in.
__herdr_claude_profiles_cli="@CLI@"

function claude {
  if [ "${HERDR_ENV:-}" = 1 ] && [ -n "${HERDR_WORKSPACE_ID:-}" ] \
     && [ -z "${HERDR_CLAUDE_PROFILE:-}" ] && [ -z "${CLAUDE_CONFIG_DIR:-}" ] \
     && [ -f "$__herdr_claude_profiles_cli" ] && command -v node >/dev/null 2>&1; then
    local __dir
    __dir="$(node "$__herdr_claude_profiles_cli" resolve 2>/dev/null | cut -f2)"
    if [ -n "$__dir" ]; then
      CLAUDE_CONFIG_DIR="$__dir" command claude "$@"
      return
    fi
  fi
  command claude "$@"
}
