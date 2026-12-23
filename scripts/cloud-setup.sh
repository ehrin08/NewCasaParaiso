#!/bin/bash
# Setup script for Claude Code cloud sessions. Not used on the user's PC.
# Load this file in the cloud environment's "Setup script" box. Put no secrets in it.
#
# The project needs Node 24.15 or newer. Cloud sessions default to Node 22 and keep
# Node 24 in /opt/node24/bin, so this checks that copy and tells Claude to use it.

new_enough() {
  "$1/node" -e '
    const [major, minor] = process.versions.node.split(".").map(Number);
    process.exit(major > 24 || (major === 24 && minor >= 15) ? 0 : 1);
  ' 2>/dev/null
}

node_bin=/opt/node24/bin
if ! new_enough "$node_bin"; then
  # The supplied copy is missing or too old: get a newer Node 24 from the npm registry.
  npm install --prefix /opt/casa-node --no-audit --no-fund 'node-linux-x64@^24.15.0' || true
  node_bin=/opt/casa-node/node_modules/node-linux-x64/bin
fi

if new_enough "$node_bin"; then
  note="This project needs Node 24.15 or newer, but the default here is Node 22. Start every command that uses node, npm or npx with: export PATH=$node_bin:\$PATH &&"
  echo "Node $("$node_bin/node" --version) is ready in $node_bin"
else
  note="Setup could not find or install Node 24.15 or newer. Tell the user before running this project's commands."
  echo "Warning: Node 24.15 or newer is not available" >&2
fi

mkdir -p "$HOME/.claude"
printf '\n# Cloud session\n\n%s\n\nRun `npm ci` once before the first check or test.\n' "$note" >> "$HOME/.claude/CLAUDE.md"

# A failing setup script can stop the session from starting.
exit 0
