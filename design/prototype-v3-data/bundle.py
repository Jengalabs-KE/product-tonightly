#!/usr/bin/env python3
"""Write the whole prototype as one self-contained HTML file (CSS, scripts and art inlined),
for sharing as a private page. The repo copy stays the source; the bundle is not committed.
Usage: python3 design/prototype-v3-data/bundle.py <out.html>"""
import base64
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
out = pathlib.Path(sys.argv[1])
html = (HERE / "index.html").read_text()
html = re.sub(r'<link rel="stylesheet" href="([\w.-]+)">', lambda m: f"<style>{(HERE / m.group(1)).read_text()}</style>", html)
art = {f.stem: "data:image/svg+xml;base64," + base64.b64encode(f.read_bytes()).decode() for f in sorted((HERE / "art").glob("*.svg"))}
html = html.replace('<script src="kit.js"></script>', f"<script>window.ART_SRC={json.dumps(art)};</script>\n<script src=\"kit.js\"></script>")
html = re.sub(r'<script src="([\w.-]+)"></script>', lambda m: f"<script>{(HERE / m.group(1)).read_text()}</script>", html)
for pat in [r"<!doctype html>", r"<html[^>]*>", r"</html>", r"<head>", r"</head>", r"<body>", r"</body>",
            r'<meta charset="utf-8">', r'<meta name="viewport"[^>]*>', r'<link rel="icon"[^>]*>']:
    html = re.sub(pat, "", html, flags=re.I)
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html.strip() + "\n")
print(f"wrote {out} ({out.stat().st_size // 1024} KB)")
