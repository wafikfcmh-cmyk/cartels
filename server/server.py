#!/usr/bin/env python3
from __future__ import annotations

import json
import mimetypes
import os
import sys
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse


ROOT = Path(__file__).resolve().parent.parent
KIOSK_DIR = ROOT / "kiosk"
ADMIN_DIR = ROOT / "admin"
CONTENT_FILE = ROOT / "content" / "content.json"
KIOSK_CONTENT_FILE = KIOSK_DIR / "content.json"


def read_content() -> dict:
    with CONTENT_FILE.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_content(payload: dict) -> None:
    serialized = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    CONTENT_FILE.write_text(serialized, encoding="utf-8")
    KIOSK_CONTENT_FILE.write_text(serialized, encoding="utf-8")


class CartelHandler(BaseHTTPRequestHandler):
    server_version = "CartelLocal/2.0"

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("[%s] %s\n" % (self.log_date_time_string(), fmt % args))

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_common_headers()
        self.end_headers()

    def do_HEAD(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path or "/"

        if path == "/api/health":
            body = json.dumps({"status": "ok", "timestamp": self._now_iso()}, ensure_ascii=False, indent=2).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self._send_common_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return

        if path == "/api/content":
            body = json.dumps(read_content(), ensure_ascii=False, indent=2).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self._send_common_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return

        if path == "/content.json":
            data = CONTENT_FILE.read_bytes()
            self.send_response(HTTPStatus.OK)
            self._send_common_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return

        file_path = self._resolve_static_path(path)
        if file_path is None or not file_path.exists() or not file_path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Resource not found")
            return

        data = file_path.read_bytes()
        ctype, _ = mimetypes.guess_type(str(file_path))
        self.send_response(HTTPStatus.OK)
        self._send_common_headers()
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path or "/"

        if path == "/api/health":
            self._send_json({"status": "ok", "timestamp": self._now_iso()})
            return

        if path == "/api/content":
            self._send_json(read_content())
            return

        if path == "/content.json":
            self._send_file(CONTENT_FILE, "application/json; charset=utf-8")
            return

        file_path = self._resolve_static_path(path)
        if file_path is None or not file_path.exists() or not file_path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Resource not found")
            return

        ctype, _ = mimetypes.guess_type(str(file_path))
        self._send_file(file_path, ctype or "application/octet-stream")

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/content":
            self.send_error(HTTPStatus.NOT_FOUND, "Resource not found")
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error(HTTPStatus.BAD_REQUEST, "Invalid content length")
            return

        raw_body = self.rfile.read(length)
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_error(HTTPStatus.BAD_REQUEST, "Invalid JSON payload")
            return

        if not isinstance(payload, dict) or "species" not in payload:
            self.send_error(HTTPStatus.BAD_REQUEST, "Content payload must include species")
            return

        write_content(payload)
        self._send_json(
            {
                "status": "saved",
                "version": payload.get("version"),
                "publishedAt": payload.get("publishedAt"),
            }
        )

    def _resolve_static_path(self, path: str) -> Path | None:
        clean_path = unquote(path)

        if clean_path in {"/", "/index.html"}:
            return KIOSK_DIR / "index.html"

        if clean_path == "/admin":
            clean_path = "/admin/"

        if clean_path.startswith("/admin/"):
            relative = clean_path[len("/admin/") :] or "index.html"
            return self._safe_join(ADMIN_DIR, relative)

        relative = clean_path.lstrip("/")
        if not relative:
            relative = "index.html"
        return self._safe_join(KIOSK_DIR, relative)

    def _safe_join(self, base: Path, relative: str) -> Path | None:
        candidate = (base / relative).resolve()
        try:
            candidate.relative_to(base.resolve())
        except ValueError:
            return None
        return candidate

    def _send_common_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store")

    def _send_json(self, payload: dict, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self._send_common_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, file_path: Path, content_type: str) -> None:
        data = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self._send_common_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _now_iso(self) -> str:
        return datetime.now(timezone.utc).isoformat()


def main() -> None:
    port = int(os.environ.get("PORT", "8080"))
    if len(sys.argv) > 1:
        port = int(sys.argv[1])

    with ThreadingHTTPServer(("0.0.0.0", port), CartelHandler) as server:
        print(f"Cartel local server listening on 0.0.0.0:{port}")
        print(f"  Kiosque      http://127.0.0.1:{port}/")
        print(f"  Back-office  http://127.0.0.1:{port}/admin/")
        print("  (depuis un autre appareil sur le même réseau : http://<IP-de-ce-PC>:{}/)".format(port))
        server.serve_forever()


if __name__ == "__main__":
    main()
