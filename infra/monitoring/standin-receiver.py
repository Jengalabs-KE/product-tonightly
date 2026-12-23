#!/usr/bin/env python3
"""A stand-in for the place alerts are sent to, for drills and tests. It reaches nobody.

    python3 infra/monitoring/standin-receiver.py --out <file> [--port <n>] [--port-file <file>]

It listens on this machine only (127.0.0.1) and adds one JSON line per message to --out: path, title, body.
alert.sh reaches it through the ntfy route (NTFY_URL=http://127.0.0.1:<port>, NTFY_TOPIC=drill); discovery's
own notices reach it through DISCOVERY_ALERT_WEBHOOK=http://127.0.0.1:<port>/discovery.
Without --port it takes a free port and writes the number to --port-file. Stop it with its process id.
"""

from __future__ import annotations

import argparse
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description="Stand-in alert receiver (this machine only)")
    parser.add_argument("--out", required=True, help="one JSON line per message is added here")
    parser.add_argument("--port", type=int, default=0, help="0 (default) takes a free port")
    parser.add_argument("--port-file", help="the port number is written here once it listens")
    args = parser.parse_args()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:  # noqa: N802 (the name http.server calls)
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode("utf-8", "replace")
            with out.open("a") as f:
                f.write(json.dumps({"path": self.path, "title": self.headers.get("Title"), "body": body}) + "\n")
            self.send_response(200)
            self.end_headers()

        def log_message(self, *_: object) -> None:
            pass  # the request line holds the topic, which is a secret on a real route

    server = HTTPServer(("127.0.0.1", args.port), Handler)
    if args.port_file:
        tmp = Path(f"{args.port_file}.tmp")
        tmp.write_text(f"{server.server_address[1]}\n")
        os.replace(tmp, args.port_file)  # a reader never sees half a number
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
