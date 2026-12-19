#!/bin/bash
# Checks the round-3 test lock, builds the live site (:4174) and a Vol-3-dummy build (:4175),
# runs the round-3 tests, then stops the servers it started. Usage: tests/run-round3.sh <log-file>
set -u
cd "$(dirname "$0")/.."
LOG="${1:?usage: run-round3.sh <log-file>}"
shasum -a 256 -c tests/LOCK-round3.sha256 > "$LOG" 2>&1 || { echo "LOCK CHECK FAILED - tests changed since they were locked" | tee -a "$LOG"; exit 2; }
npm run build >> "$LOG" 2>&1 || { echo "BUILD FAILED" | tee -a "$LOG"; exit 3; }
VITE_DUMMY_VOL3=1 node_modules/.bin/vite build --outDir dist-vol3 >> "$LOG" 2>&1 || { echo "VOL3 BUILD FAILED" | tee -a "$LOG"; exit 3; }
node_modules/.bin/vite preview --port 4174 --strictPort --bypass-lock >> "$LOG.server" 2>&1 &
P1=$!
node_modules/.bin/vite preview --port 4175 --strictPort --bypass-lock --outDir dist-vol3 >> "$LOG.server" 2>&1 &
P2=$!
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:4174/ && curl -s -o /dev/null http://localhost:4175/ && break; sleep 0.5; done
node --test --test-reporter=spec tests/joy-round3.test.mjs 2>&1 | tee -a "$LOG"
STATUS=${PIPESTATUS[0]}
kill "$P1" "$P2" 2>/dev/null
exit "$STATUS"
