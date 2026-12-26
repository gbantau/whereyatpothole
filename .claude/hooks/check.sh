#!/bin/sh
# Sends Claude back to work once if the checks fail. The second time it may stop and ask.
grep -q '"stop_hook_active": *true' && exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -f package.json ] || exit 0
out=$(npm run --silent check 2>&1) && exit 0
printf '%s\n' "$out" | tail -40 >&2
exit 2
