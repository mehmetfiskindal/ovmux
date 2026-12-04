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

# Wait until the server is actually listening on INGEST_PORT
READY=0
for _ in $(seq 1 50); do
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "ERROR: OvMux server exited before listening on port $INGEST_PORT" >&2
    wait "$SERVER_PID" || true
    exit 1
  fi
  if ss -tln 2>/dev/null | grep -qE "[:.]${INGEST_PORT}[[:space:]]"; then
    READY=1
    break
  fi
  sleep 0.2
done

if [[ "$READY" -ne 1 ]]; then
  echo "ERROR: Timed out waiting for OvMux ingest port $INGEST_PORT" >&2
  exit 1
fi

rpicam-vid \
  --nopreview \
  --timeout 0 \
  --codec mjpeg \
  --width 1280 \
  --height 720 \
  --framerate 15 \
  --flush \
  --output "tcp://127.0.0.1:${INGEST_PORT}"
