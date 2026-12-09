#!/bin/sh
# The herdr TUI popup: pick a Claude profile for a new session, or set the space's default.
# PICKER_MODE is "new" or "default"; PICKER_WORKSPACE_ID and PICKER_PANE_ID say where.

set -u
ROOT="${HERDR_PLUGIN_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
CLI="$ROOT/mods/claude-profiles/claude-profile"
ACT="$ROOT/tui/claude-profiles.sh"
HERDR="${HERDR_BIN_PATH:-herdr}"
MODE=${PICKER_MODE:-new}
WS=${PICKER_WORKSPACE_ID:-${HERDR_WORKSPACE_ID:-}}
PANE=${PICKER_PANE_ID:-}

LIST=$(mktemp "${TMPDIR:-/tmp}/claude-profiles.XXXXXX") || exit 1
"$CLI" list > "$LIST"
COUNT=$(wc -l < "$LIST" | tr -d ' ')

LABEL=
[ -n "$WS" ] && LABEL=$("$HERDR" workspace get "$WS" 2>/dev/null | grep -o '"workspace":{[^}]*' | grep -o '"label":"[^"]*"' | head -n 1 | cut -d'"' -f4)
KEY="tui:$LABEL"

nth() { sed -n "${1}p" "$LIST" | cut -f"$2"; }
index_of() { awk -F '\t' -v id="$1" '$1 == id { print NR; exit }' "$LIST"; }
# Menu name: "claude - Change.org" reads as "Claude Code · Change.org".
name() {
  l=$(nth "$1" 2)
  case "$l" in
    *' - '*) printf 'Claude Code · %s' "${l##* - }" ;;
    *) i=$(nth "$1" 1); printf 'Claude Code · %s%s' "$(printf '%.1s' "$i" | tr '[:lower:]' '[:upper:]')" "${i#?}" ;;
  esac
}

SEL=$(index_of "$("$CLI" current "$KEY")"); SEL=${SEL:-1}
MSG=

E=$(printf '\033')
B="${E}[1m"; D="${E}[2m"; R="${E}[0m"; ACC="${E}[38;5;173m"; Y="${E}[33m"

render() {
  printf '%s[H%s[2J' "$E" "$E"
  if [ "$MODE" = default ]; then printf ' %sDefault Claude profile%s\n' "$B" "$R"; else printf ' %sNew Claude session%s\n' "$B" "$R"; fi
  space_default=$("$CLI" get "$KEY" 2>/dev/null || true)
  global=$("$CLI" get global 2>/dev/null || true)
  printf ' %s%s%s\n\n' "$D" "${LABEL:-no space}" "$R"
  i=1
  while [ "$i" -le "$COUNT" ]; do
    id=$(nth "$i" 1); dir=$(nth "$i" 3)
    # shellcheck disable=SC2088 # a literal ~ for display
    case "$dir" in "$HOME"/*) dir="~${dir#"$HOME"}" ;; '') dir='~/.claude' ;; esac
    tag=
    [ "$id" = "$space_default" ] && tag=" ${Y}★ this space${R}"
    [ "$id" = "$global" ] && [ "$id" != "$space_default" ] && tag=" ${D}default${R}"
    if [ "$i" = "$SEL" ]; then
      printf ' %s›%s %d  %s%s%s%s\n' "$ACC" "$R" "$i" "$B" "$(name "$i")" "$R" "$tag"
    else
      printf '   %d  %s%s\n' "$i" "$(name "$i")" "$tag"
    fi
    printf '      %s%s%s\n' "$D" "$dir" "$R"
    i=$((i + 1))
  done
  printf '\n'
  if [ "$MODE" = default ]; then
    printf ' %s↵ set for this space · c clear · g everywhere · esc close%s\n' "$D" "$R"
  else
    printf ' %s↵ new tab · s split · d space default · esc close%s\n' "$D" "$R"
  fi
  [ -n "$MSG" ] && printf '\n %s\n' "$MSG"
}

OLD=$(stty -g)
cleanup() { stty "$OLD"; printf '%s[?25h' "$E"; rm -f "$LIST"; }
trap cleanup EXIT
trap 'exit 0' INT TERM
stty -icanon -echo min 1 time 0
printf '%s[?25l' "$E"

readkey() {
  k=$(dd bs=1 count=1 2>/dev/null)
  if [ "$k" = "$E" ]; then
    stty min 0 time 1
    rest=$(dd bs=2 count=1 2>/dev/null)
    stty min 1 time 0
    case "$rest" in '[A') k=up ;; '[B') k=down ;; '') k=esc ;; *) k=other ;; esac
  fi
  [ -z "$k" ] && k=enter
  printf '%s' "$k"
}

start() {
  cleanup; trap - EXIT
  exec sh "$ACT" launch "$(nth "$SEL" 1)" "$WS" "$PANE" "$1"
}

set_space() {
  [ -n "$LABEL" ] || { MSG="No space to set a default for."; return; }
  "$CLI" set "$KEY" "$1" && MSG=$([ -n "$1" ] && printf 'This space now starts on %s.' "$(name "$SEL")" || printf 'Cleared the default for this space.')
}

while :; do
  render
  k=$(readkey)
  case "$k" in
    up|k) SEL=$(( (SEL + COUNT - 2) % COUNT + 1 )) ;;
    down|j) SEL=$(( SEL % COUNT + 1 )) ;;
    [1-9]) [ "$k" -le "$COUNT" ] && SEL=$k && [ "$MODE" = new ] && start tab ;;
    enter) if [ "$MODE" = new ]; then start tab; else set_space "$(nth "$SEL" 1)"; exit 0; fi ;;
    s) [ "$MODE" = new ] && start split ;;
    d) set_space "$(nth "$SEL" 1)" ;;
    c) set_space "" ;;
    g) "$CLI" set global "$(nth "$SEL" 1)" && MSG="New sessions everywhere default to $(name "$SEL")." ;;
    esc|q) exit 0 ;;
  esac
done
