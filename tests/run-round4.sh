#!/bin/bash
# Checks the round-4 test lock, builds the live site (:4184) and a Vol-3-dummy build (:4185),
# runs the round-4 tests, then stops the servers it started. Usage: tests/run-round4.sh <log-file>
set -u
cd "$(dirname "$0")/.."
LOG="${1:?usage: run-round4.sh <log-file>}"
shasum -a 256 -c tests/LOCK-round4.sha256 > "$LOG" 2>&1 || { echo "LOCK CHECK FAILED - tests changed since they were locked" | tee -a "$LOG"; exit 2; }
node_modules/.bin/vite build --outDir dist-r4 >> "$LOG" 2>&1 || { echo "BUILD FAILED" | tee -a "$LOG"; exit 3; }
VITE_DUMMY_VOL3=1 node_modules/.bin/vite build --outDir dist-r4-vol3 >> "$LOG" 2>&1 || { echo "VOL3 BUILD FAILED" | tee -a "$LOG"; exit 3; }
node_modules/.bin/vite preview --port 4184 --strictPort --bypass-lock --outDir dist-r4 >> "$LOG.server" 2>&1 &
P1=$!
node_modules/.bin/vite preview --port 4185 --strictPort --bypass-lock --outDir dist-r4-vol3 >> "$LOG.server" 2>&1 &
P2=$!
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:4184/ && curl -s -o /dev/null http://localhost:4185/ && break; sleep 0.5; done
node --test --test-reporter=spec tests/joy-round4.test.mjs 2>&1 | tee -a "$LOG"
STATUS=${PIPESTATUS[0]}
kill "$P1" "$P2" 2>/dev/null
exit "$STATUS"
