#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
port="${OVMUX_CAMERA_PORT:-8080}"

if [[ -z "${OVMUX_RTMP_URL:-}" && ( -z "${OVMUX_RTMP_PLATFORM:-}" || -z "${OVMUX_RTMP_KEY:-}" ) ]]; then
  echo "OVMUX_RTMP_URL veya OVMUX_RTMP_PLATFORM ve OVMUX_RTMP_KEY gerekli." >&2
  exit 1
fi

for program in python3 rpicam-vid node ffmpeg curl; do
  command -v "$program" >/dev/null || { echo "$program bulunamadı." >&2; exit 1; }
done

camera_pid=
relay_pid=
cleanup() {
  if [[ -n "$relay_pid" ]]; then
    kill -TERM "$relay_pid" 2>/dev/null || true
    wait "$relay_pid" 2>/dev/null || true
  fi
  if [[ -n "$camera_pid" ]]; then
    kill -TERM "$camera_pid" 2>/dev/null || true
    wait "$camera_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

python3 "$root/raspberry-pi/server.py" --port "$port" &
camera_pid=$!

ready=false
for ((attempt = 0; attempt < 20; attempt++)); do
  if ! kill -0 "$camera_pid" 2>/dev/null; then
    break
  fi
  if curl -fs --max-time 1 "http://127.0.0.1:$port/api/status" | python3 -c '
import json
import sys

try:
    sys.exit(0 if json.load(sys.stdin).get("cameraReady") is True else 1)
except ValueError:
    sys.exit(1)
'; then
    ready=true
    break
  fi
  sleep 0.5
done
if [[ "$ready" != true ]] || ! kill -0 "$camera_pid" 2>/dev/null; then
  echo "Pi kamerası yayına hazır hale gelmedi." >&2
  exit 1
fi

node "$root/scripts/relay-rtmp.ts" \
  --ip 127.0.0.1 --port "$port" --stream-port "$port" \
  --mic "${OVMUX_MIC:-none}" --platform "${OVMUX_RTMP_PLATFORM:-}" "$@" &
relay_pid=$!
wait "$relay_pid"
