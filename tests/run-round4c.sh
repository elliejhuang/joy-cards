#!/bin/bash
# Checks the round-4c test lock, builds the site, serves it on :4187, runs the round-4c tests,
# then stops the server it started. Usage: tests/run-round4c.sh <log-file>
set -u
cd "$(dirname "$0")/.."
LOG="${1:?usage: run-round4c.sh <log-file>}"
shasum -a 256 -c tests/LOCK-round4c.sha256 > "$LOG" 2>&1 || { echo "LOCK CHECK FAILED - tests changed since they were locked" | tee -a "$LOG"; exit 2; }
node_modules/.bin/vite build --outDir dist-r4c >> "$LOG" 2>&1 || { echo "BUILD FAILED" | tee -a "$LOG"; exit 3; }
node_modules/.bin/vite preview --port 4187 --strictPort --bypass-lock --outDir dist-r4c >> "$LOG.server" 2>&1 &
P1=$!
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:4187/ && break; sleep 0.5; done
node --test --test-reporter=spec tests/joy-round4c.test.mjs 2>&1 | tee -a "$LOG"
STATUS=${PIPESTATUS[0]}
kill "$P1" 2>/dev/null
exit "$STATUS"
