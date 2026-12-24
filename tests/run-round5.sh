#!/bin/bash
# Checks the round-5 test lock, builds the site, serves it on :4190, runs the round-5 tests,
# then stops the server it started. Usage: tests/run-round5.sh <log-file>
set -u
cd "$(dirname "$0")/.."
LOG="${1:?usage: run-round5.sh <log-file>}"
shasum -a 256 -c tests/LOCK-round5.sha256 > "$LOG" 2>&1 || { echo "LOCK CHECK FAILED - tests changed since they were locked" | tee -a "$LOG"; exit 2; }
node_modules/.bin/vite build --outDir dist-r5 >> "$LOG" 2>&1 || { echo "BUILD FAILED" | tee -a "$LOG"; exit 3; }
node_modules/.bin/vite preview --port 4190 --strictPort --bypass-lock --outDir dist-r5 >> "$LOG.server" 2>&1 &
P1=$!
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:4190/ && break; sleep 0.5; done
node --test --test-reporter=spec tests/joy-round5.test.mjs 2>&1 | tee -a "$LOG"
STATUS=${PIPESTATUS[0]}
kill "$P1" 2>/dev/null
exit "$STATUS"
