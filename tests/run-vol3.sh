#!/bin/bash
# Builds the site, serves it on :4192, runs the Volume 3 tests,
# then stops the server it started. Usage: tests/run-vol3.sh <log-file>
set -u
cd "$(dirname "$0")/.."
LOG="${1:?usage: run-vol3.sh <log-file>}"
node_modules/.bin/vite build --outDir dist-r-vol3 >> "$LOG" 2>&1 || { echo "BUILD FAILED" | tee -a "$LOG"; exit 3; }
node_modules/.bin/vite preview --port 4192 --strictPort --bypass-lock --outDir dist-r-vol3 >> "$LOG.server" 2>&1 &
P1=$!
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:4192/ && break; sleep 0.5; done
node --test --test-reporter=spec tests/joy-vol3.test.mjs 2>&1 | tee -a "$LOG"
STATUS=${PIPESTATUS[0]}
kill "$P1" 2>/dev/null
exit "$STATUS"
