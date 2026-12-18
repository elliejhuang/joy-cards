#!/bin/bash
# Checks the test lock, builds the site, serves it on :4174, runs the feedback tests, then
# stops the server it started. Usage: tests/run-locked.sh <log-file>
set -u
cd "$(dirname "$0")/.."
LOG="${1:?usage: run-locked.sh <log-file>}"
shasum -a 256 -c tests/LOCK.sha256 > "$LOG" 2>&1 || { echo "LOCK CHECK FAILED - tests changed since they were locked" | tee -a "$LOG"; exit 2; }
npm run build >> "$LOG" 2>&1 || { echo "BUILD FAILED" | tee -a "$LOG"; exit 3; }
node_modules/.bin/vite preview --port 4174 --strictPort >> "$LOG.server" 2>&1 &
PREVIEW=$!
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:4174/ && break; sleep 0.5; done
node --test --test-reporter=spec tests/joy-feedback.test.mjs 2>&1 | tee -a "$LOG"
STATUS=${PIPESTATUS[0]}
kill "$PREVIEW" 2>/dev/null
exit "$STATUS"
