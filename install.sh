#!/bin/sh
# Install the claude-profiles mod into the Herdr app (macOS, Linux).
#   sh install.sh          copy the mod into ~/.config/herdr-app/mods/claude-profiles
#   sh install.sh --link   also put claude-profile on PATH (~/.local/bin)
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
SRC="$HERE/mods/claude-profiles"
APP="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
DEST="$APP/mods/claude-profiles"

[ -d "$APP" ] || { printf 'No Herdr app folder at %s. Start Herdr once, then run this again.\n' "$APP" >&2; exit 1; }

mkdir -p "$DEST/icons"
cp "$SRC/main.js" "$SRC/mod.json" "$SRC/claude-profile" "$DEST/"
cp "$SRC"/icons/*.svg "$DEST/icons/"
chmod +x "$DEST/claude-profile"
printf 'Installed the mod in %s\n' "$DEST"

if command -v herdr-app >/dev/null 2>&1; then
  herdr-app check "$DEST"
  # The first open writes one + menu entry per profile into programs.json.
  if herdr-app 'do' mod.open --name claude-profiles >/dev/null 2>&1; then
    printf 'Opened it once in Herdr so the + menu lists your profiles. Press Esc to close it.\n'
  fi
fi

if [ "${1:-}" = --link ]; then
  mkdir -p "$HOME/.local/bin"
  ln -sf "$DEST/claude-profile" "$HOME/.local/bin/claude-profile"
  printf 'Linked %s\n' "$HOME/.local/bin/claude-profile"
fi

cat <<EOF

To make plain \`claude\` in a Herdr terminal start on the space's profile, add this to ~/.zshrc or ~/.bashrc:

  [ -x "$DEST/claude-profile" ] && eval "\$("$DEST/claude-profile" hook)"
EOF
