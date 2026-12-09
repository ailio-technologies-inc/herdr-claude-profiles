#!/bin/sh
# Actions for the herdr TUI plugin. POSIX sh; the profiles and defaults are
# claude-profile's, so the TUI and the Herdr app share them.
#   claude-profiles.sh open-picker [new|default]   the popup picker
#   claude-profiles.sh new-default                 a Claude tab on the space's default
#   claude-profiles.sh launch ID WORKSPACE PANE [tab|split]

set -u
ROOT="${HERDR_PLUGIN_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
CLI="$ROOT/mods/claude-profiles/claude-profile"
HERDR="${HERDR_BIN_PATH:-herdr}"

# A string field from the context JSON herdr gives plugin commands.
ctx() { printf '%s' "${HERDR_PLUGIN_CONTEXT_JSON:-}" | grep -o "\"$1\":\"[^\"]*\"" | head -n 1 | cut -d'"' -f4; }

workspace() { w=$(ctx workspace_id); printf '%s' "${w:-${HERDR_WORKSPACE_ID:-}}"; }
pane() { p=$(ctx focused_pane_id); printf '%s' "${p:-${HERDR_PANE_ID:-}}"; }

shq() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }

launch() {
  id=$1; ws=$2; pn=$3; where=${4:-tab}
  label=$("$CLI" list | awk -F '\t' -v id="$id" '$1 == id { print $2; exit }')
  cwd=$HOME
  if [ -n "$pn" ]; then
    c=$("$HERDR" pane get "$pn" 2>/dev/null | grep -o '"foreground_cwd":"[^"]*"' | head -n 1 | cut -d'"' -f4)
    [ -n "$c" ] && cwd=$c
  fi
  if [ "$where" = split ] && [ -n "$pn" ]; then
    out=$("$HERDR" pane split "$pn" --direction right --cwd "$cwd" --focus) || exit 1
  else
    out=$("$HERDR" tab create --workspace "$ws" --cwd "$cwd" --label "${label:-claude}" --focus) || exit 1
  fi
  new=$(printf '%s' "$out" | grep -o '"pane_id":"[^"]*"' | head -n 1 | cut -d'"' -f4)
  [ -n "$new" ] || { printf 'claude-profiles: no pane in %s\n' "$out" >&2; exit 1; }
  "$HERDR" pane run "$new" "$(shq "$CLI") run $(shq "$id")" >/dev/null
}

case "${1:-}" in
  open-picker)
    mode=${2:-new}
    set -- plugin pane open --plugin ailio.claude-profiles --entrypoint picker --env "PICKER_MODE=$mode"
    ws=$(workspace); [ -n "$ws" ] && set -- "$@" --env "PICKER_WORKSPACE_ID=$ws"
    pn=$(pane); [ -n "$pn" ] && set -- "$@" --env "PICKER_PANE_ID=$pn"
    "$HERDR" "$@" >/dev/null
    ;;
  new-default)
    ws=$(workspace)
    label=$("$HERDR" workspace get "$ws" 2>/dev/null | grep -o '"workspace":{[^}]*' | grep -o '"label":"[^"]*"' | head -n 1 | cut -d'"' -f4)
    launch "$("$CLI" current "tui:$label")" "$ws" "$(pane)"
    ;;
  launch) shift; launch "$@" ;;
  *) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
