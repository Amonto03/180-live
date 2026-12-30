#!/bin/bash
# Start the installed Codex CLI in this project. No remote publication or install.
set -eu
cd -P -- "$(dirname -- "$0")"
if ! command -v codex >/dev/null 2>&1; then
    printf '%s\n' 'Codex CLI is not on your PATH. Open this extracted folder in your Codex client.' "$PWD"
    exit 1
fi
if [ ! -f AGENTS.md ] || [ ! -f src/studio.js ]; then
    echo 'Keep this launcher at the root of the complete 180-live checkout.' >&2
    exit 1
fi
exec codex -C "$PWD"
