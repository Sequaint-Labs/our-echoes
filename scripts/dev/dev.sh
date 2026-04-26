#!/usr/bin/env bash
# Dev wrapper: runs `next dev --webpack` and the route pre-warmer in parallel.
# We use a tiny bash wrapper instead of adding `concurrently` as a dependency
# (it isn't installed, and we don't want to pull in a dev dep just for this).
# Cross-platform note: macOS + Linux ship bash by default; this script does
# not need to work on Windows because the team develops on macOS.

set -u

NEXT_CMD=("next" "dev" "--webpack")
PREWARM_CMD=("node" "scripts/dev/prewarm-routes.mjs")

# Start Next dev in background.
"${NEXT_CMD[@]}" &
NEXT_PID=$!

# Start pre-warmer in background; it polls the server until ready.
"${PREWARM_CMD[@]}" &
PREWARM_PID=$!

cleanup() {
  trap - INT TERM EXIT
  # Kill children if still alive. `kill -0` checks existence without signaling.
  if kill -0 "$PREWARM_PID" 2>/dev/null; then
    kill "$PREWARM_PID" 2>/dev/null || true
  fi
  if kill -0 "$NEXT_PID" 2>/dev/null; then
    kill "$NEXT_PID" 2>/dev/null || true
  fi
  # Give them a moment, then ensure they're gone.
  sleep 0.2
  if kill -0 "$NEXT_PID" 2>/dev/null; then
    kill -9 "$NEXT_PID" 2>/dev/null || true
  fi
}

trap cleanup INT TERM EXIT

# Wait for Next; when it exits (Ctrl+C), cleanup trap kills the pre-warmer.
wait "$NEXT_PID"
NEXT_EXIT=$?
exit $NEXT_EXIT
