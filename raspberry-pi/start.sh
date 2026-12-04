#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-8080}"
INGEST_PORT="${INGEST_PORT:-9000}"

if [[ -x "$DIR/dist/ovmux-pi" ]]; then
  "$DIR/dist/ovmux-pi" --port "$PORT" --ingest-port "$INGEST_PORT" &
else
  node "$DIR/server.ts" --port "$PORT" --ingest-port "$INGEST_PORT" &
fi
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 0.5

rpicam-vid \
  --nopreview \
  --timeout 0 \
  --codec mjpeg \
  --width 1280 \
  --height 720 \
  --framerate 15 \
  --flush \
  --output "tcp://127.0.0.1:${INGEST_PORT}"
