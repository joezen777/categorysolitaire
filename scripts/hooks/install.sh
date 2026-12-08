#!/bin/sh
# Installs the commit-msg hook into this clone (all worktrees share it). Run from anywhere inside the clone:
#   sh scripts/hooks/install.sh
# The hook is COPIED (not core.hooksPath) because app branches have no scripts/ directory: a hooksPath pointing at
# scripts/hooks would silently disable the hook whenever an app branch is checked out.
# From a clone that has only an app branch checked out:
#   git fetch origin main && git show origin/main:scripts/hooks/commit-msg > "$(git rev-parse --git-common-dir)/hooks/commit-msg" \
#     && chmod +x "$(git rev-parse --git-common-dir)/hooks/commit-msg"
set -e
here=$(cd "$(dirname "$0")" && pwd)
hooks="$(git rev-parse --git-common-dir)/hooks"
mkdir -p "$hooks"
cp "$here/commit-msg" "$hooks/commit-msg"
chmod +x "$hooks/commit-msg"
if [ -n "$(git config --get core.hooksPath || true)" ]; then
  echo "warning: core.hooksPath is set to '$(git config --get core.hooksPath)'; git ignores $hooks while it is set." >&2
  echo "         Unset it (git config --unset core.hooksPath) or copy commit-msg into that directory too." >&2
fi
echo "installed commit-msg hook in $hooks"
