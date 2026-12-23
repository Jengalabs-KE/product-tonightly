#!/usr/bin/env python3
"""A small stand-in for the Supabase Storage API, in memory, for test-backup.sh. Made-up files only.

  fake-storage.py <port>      listens on 127.0.0.1 only; the service key it wants is "test-service-key"
"""

import json
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BUCKETS = {}  # id -> settings
FILES = {}  # (bucket, path) -> (bytes, content type)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def answer(self, code, body, content_type="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("content-type", content_type)
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def handle_one(self):
        length = int(self.headers.get("content-length") or 0)
        body = self.rfile.read(length) if length else b""
        if self.headers.get("authorization") != "Bearer test-service-key":
            return self.answer(403, {"message": "wrong key"})
        parts = [urllib.parse.unquote(p) for p in self.path.strip("/").split("/")]
        if parts == ["bucket"]:
            if self.command == "GET":
                return self.answer(200, list(BUCKETS.values()))
            settings = json.loads(body)
            BUCKETS[settings["id"]] = settings
            return self.answer(200, {"name": settings["id"]})
        if parts[0] != "object":
            return self.answer(404, {"statusCode": "404"})
        if parts[1] == "list":
            want = json.loads(body)
            prefix, found = want.get("prefix", ""), {}
            for (bucket, path), (data, kind) in FILES.items():
                if bucket == parts[2] and path.startswith(prefix):
                    head, slash, _ = path[len(prefix):].partition("/")
                    found[head] = {"name": head, "id": None, "metadata": None} if slash else \
                        {"name": head, "id": path, "metadata": {"mimetype": kind}}
            page = [found[k] for k in sorted(found)]
            return self.answer(200, page[want.get("offset", 0):][: want.get("limit", 100)])
        bucket, path = parts[1], "/".join(parts[2:])
        if self.command == "GET":
            if (bucket, path) not in FILES:
                return self.answer(400, {"statusCode": "404", "error": "not_found"})
            data, kind = FILES[(bucket, path)]
            return self.answer(200, data, kind)
        if self.command == "DELETE":
            for gone in json.loads(body)["prefixes"]:
                FILES.pop((bucket, gone), None)
            return self.answer(200, [])
        if bucket not in BUCKETS:
            return self.answer(400, {"statusCode": "404", "error": "Bucket not found"})
        if (bucket, path) in FILES:
            return self.answer(400, {"statusCode": "409", "error": "Duplicate"})
        FILES[(bucket, path)] = (body, self.headers.get("content-type") or "application/octet-stream")
        return self.answer(200, {"Key": f"{bucket}/{path}"})

    do_GET = do_POST = do_DELETE = handle_one


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
