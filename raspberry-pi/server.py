#!/usr/bin/env python3
"""Headless IMX219 preview and MJPEG source for OvMux."""

import argparse
import json
import signal
import socket
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

PREVIEW = b"""<!doctype html>
<html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>OvMux | Raspberry Pi</title>
<main><h1>OvMux</h1><img src="/stream" alt="Canli kamera" style="max-width:100%">
<p><a href="/capture" download="ovmux.jpg">Kareyi indir</a></p></main></html>
"""


class Camera:
    def __init__(self, command):
        self.changed = threading.Condition()
        self.sequence = 0
        self.frame = None
        self.closed = False
        self.process = subprocess.Popen(command, stdout=subprocess.PIPE)
        self.reader = threading.Thread(target=self.read_frames, daemon=True)
        self.reader.start()

    def read_frames(self):
        buffer = bytearray()
        try:
            while chunk := self.process.stdout.read1(65536):
                buffer.extend(chunk)
                while (start := buffer.find(b"\xff\xd8")) >= 0:
                    if start:
                        del buffer[:start]
                    end = buffer.find(b"\xff\xd9", 2)
                    if end < 0:
                        break
                    end += 2
                    frame = bytes(buffer[:end])
                    del buffer[:end]
                    with self.changed:
                        self.frame = frame
                        self.sequence += 1
                        self.changed.notify_all()
                if len(buffer) > 16 * 1024 * 1024:
                    buffer.clear()
        finally:
            with self.changed:
                self.closed = True
                self.frame = None
                self.changed.notify_all()

    def next_frame(self, after=0):
        with self.changed:
            self.changed.wait_for(
                lambda: self.closed or self.sequence > after, timeout=5
            )
            if self.closed or self.sequence <= after:
                return after, None
            return self.sequence, self.frame

    def close(self):
        self.process.terminate()
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()
        self.reader.join()
        self.process.stdout.close()


class PreviewServer(ThreadingHTTPServer):
    def __init__(self, address, camera):
        self.camera = camera
        super().__init__(address, Handler)


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(10)
        super().setup()

    def reply(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        try:
            self.serve_path(urlsplit(self.path).path)
        except (ConnectionError, socket.timeout):
            pass

    def serve_path(self, path):
        camera = self.server.camera
        if path == "/":
            self.reply(200, "text/html; charset=utf-8", PREVIEW)
        elif path == "/api/status":
            with camera.changed:
                ready = camera.frame is not None
            self.reply(200, "application/json", json.dumps({"cameraReady": ready}).encode())
        elif path in ("/capture", "/stream"):
            sequence, frame = camera.next_frame()
            if frame is None:
                self.send_error(503, "Camera unavailable")
            elif path == "/capture":
                self.reply(200, "image/jpeg", frame)
            else:
                self.stream(camera, sequence, frame)
        else:
            self.send_error(404)

    def stream(self, camera, sequence, frame):
        self.send_response(200)
        self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        while frame is not None:
            self.wfile.write(
                f"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: {len(frame)}\r\n\r\n".encode()
            )
            self.wfile.write(frame)
            self.wfile.write(b"\r\n")
            sequence, frame = camera.next_frame(sequence)
        self.wfile.write(b"--frame--\r\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    command = [
        "rpicam-vid", "--nopreview", "--timeout", "0", "--codec", "mjpeg",
        "--width", "1280", "--height", "720", "--framerate", "15", "--flush",
        "--output", "-",
    ]
    camera = Camera(command)

    def stop(_signal, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop)
    try:
        with PreviewServer(("127.0.0.1", args.port), camera) as server:
            print(f"OvMux: http://127.0.0.1:{server.server_port}", flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        camera.close()


if __name__ == "__main__":
    main()
