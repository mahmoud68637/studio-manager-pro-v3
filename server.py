#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""EVG Studio Manager Pro

تشغيل محلي:
    python server.py
ثم افتح:
    http://localhost:8000

النشر على Render/Replit:
    Start command: python server.py
"""
from __future__ import annotations

import json
import mimetypes
import os
import shutil
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DATA_DIR = BASE_DIR / "data"
DB_FILE = DATA_DIR / "db.json"
BACKUP_DIR = DATA_DIR / "backups"
MAX_BODY_SIZE = int(os.environ.get("MAX_BODY_SIZE", str(85 * 1024 * 1024)))

DEFAULT_DATA = {
    "version": "3.0.0",
    "profile": {
        "name": "م. محمود سعد",
        "title": "Senior Graphic Designer | Video Editor",
        "avatarUrl": "/static/profile.png",
    },
    "settings": {"theme": "dark", "currency": "ج.م", "accent": "red"},
    "budgets": [
        {"id": "budget-apr-2026", "month": "2026-04", "goal": 15000},
        {"id": "budget-may-2026", "month": "2026-05", "goal": 25000},
    ],
    "clients": [],
    "payments": [],
    "notesLog": [],
    "plans": [],
    "shoots": [],
    "publishes": [],
}


def now_stamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def ensure_database() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    if not DB_FILE.exists():
        DB_FILE.write_text(json.dumps(DEFAULT_DATA, ensure_ascii=False, indent=2), encoding="utf-8")


def read_database() -> dict:
    ensure_database()
    try:
        with DB_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else dict(DEFAULT_DATA)
    except json.JSONDecodeError:
        broken = BACKUP_DIR / f"db-broken-{now_stamp()}.json"
        shutil.move(str(DB_FILE), str(broken))
        DB_FILE.write_text(json.dumps(DEFAULT_DATA, ensure_ascii=False, indent=2), encoding="utf-8")
        return dict(DEFAULT_DATA)


def write_database(data: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    if DB_FILE.exists():
        snapshot = BACKUP_DIR / f"db-before-write-{now_stamp()}.json"
        try:
            shutil.copy2(DB_FILE, snapshot)
        except OSError:
            pass
    tmp = DB_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(DB_FILE)


class StudioHandler(SimpleHTTPRequestHandler):
    server_version = "EVGStudioManagerPro/3.0"

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def _send_json(self, data: dict, status: int = 200) -> None:
        payload = json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _send_error_json(self, message: str, status: int = 400) -> None:
        self._send_json({"ok": False, "message": message}, status=status)

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/health":
            self._send_json({"ok": True, "app": "EVG Studio Manager Pro", "version": "3.0.0"})
            return

        if path == "/api/data":
            self._send_json(read_database())
            return

        if path == "/api/backup":
            data = json.dumps(read_database(), ensure_ascii=False, indent=2).encode("utf-8")
            filename = f"studio-backup-{datetime.now().strftime('%Y-%m-%d')}.json"
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if path in ("/", ""):
            path = "/index.html"

        requested = (PUBLIC_DIR / path.lstrip("/")).resolve()
        try:
            requested.relative_to(PUBLIC_DIR)
        except ValueError:
            self.send_error(403)
            return

        if requested.is_dir():
            requested = requested / "index.html"
        if not requested.exists():
            requested = PUBLIC_DIR / "index.html"

        content_type = mimetypes.guess_type(str(requested))[0] or "application/octet-stream"
        body = requested.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path != "/api/data":
            self._send_error_json("المسار غير موجود", status=404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_error_json("حجم البيانات غير صحيح", status=411)
            return
        if length <= 0:
            self._send_error_json("لم يتم إرسال بيانات")
            return
        if length > MAX_BODY_SIZE:
            self._send_error_json("حجم البيانات كبير جدًا. قلل حجم الصور أو ارفع نسخة أخف.", status=413)
            return
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_error_json("ملف JSON غير صالح")
            return
        if not isinstance(data, dict):
            self._send_error_json("شكل البيانات غير صحيح")
            return
        write_database(data)
        self._send_json({"ok": True, "savedAt": datetime.now().isoformat(timespec="seconds")})

    def log_message(self, fmt: str, *args: object) -> None:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {fmt % args}")


def main() -> None:
    ensure_database()
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "0.0.0.0")
    server = ThreadingHTTPServer((host, port), StudioHandler)
    print(f"EVG Studio Manager Pro is running on http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")


if __name__ == "__main__":
    main()
