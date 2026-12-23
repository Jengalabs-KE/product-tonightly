#!/usr/bin/env python3
"""Plansy's photo store (the Supabase Storage API), for backup and restore. Standard library only.

  photos.py export <folder>                 copy every bucket and file into <folder>
  photos.py count                           print how many files the store holds
  photos.py import <folder> <pending> <referenced> <deleted>
                                            put the files back, except those of deleted people

The store's address and service key come from the environment (STORAGE_API, STORAGE_KEY), never
from the command line. Files are saved under numbers, so no stored path becomes a path on disk.
Only counts are printed: never a file path, which can carry an account ID.
"""

import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PAGE = 1000


class StoreError(Exception):
    pass


def request(method, route, body=None, headers=None, ok_missing=False):
    base = os.environ["STORAGE_API"].rstrip("/")
    key = os.environ["STORAGE_KEY"]
    head = {"authorization": f"Bearer {key}", "apikey": key, **(headers or {})}
    if isinstance(body, (dict, list)):
        body = json.dumps(body).encode()
        head["content-type"] = "application/json"
    for attempt in range(3):
        req = urllib.request.Request(base + route, data=body, method=method, headers=head)
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                return res.read(), res.headers.get("content-type", "")
        except urllib.error.HTTPError as e:
            text = e.read().decode(errors="replace")
            # Storage answers 400 with statusCode 404 for a file that is not there.
            if ok_missing and (e.code == 404 or '"404"' in text or "not_found" in text):
                return None, ""
            if e.code < 500 or attempt == 2:
                raise StoreError(f"the photo store answered {e.code} to {method} {route.split('/')[1]}") from None
        except (urllib.error.URLError, OSError) as e:
            if attempt == 2:
                raise StoreError(f"the photo store cannot be reached: {getattr(e, 'reason', e)}") from None
        time.sleep(1 + attempt)


def quote(path):
    return "/".join(urllib.parse.quote(p, safe="") for p in path.split("/"))


def buckets():
    body, _ = request("GET", "/bucket")
    return json.loads(body)


def files(bucket, prefix=""):
    """Every file under a prefix. The API lists one folder level: a folder has no id."""
    offset = 0
    while True:
        body, _ = request(
            "POST",
            f"/object/list/{urllib.parse.quote(bucket, safe='')}",
            {"prefix": prefix, "limit": PAGE, "offset": offset, "sortBy": {"column": "name", "order": "asc"}},
        )
        page = json.loads(body)
        for item in page:
            path = f"{prefix}{item['name']}"
            if item.get("id") is None:
                yield from files(bucket, path + "/")
            else:
                yield path, (item.get("metadata") or {}).get("mimetype")
        if len(page) < PAGE:
            return
        offset += PAGE


def read_file(bucket, path):
    body, content_type = request("GET", f"/object/{urllib.parse.quote(bucket, safe='')}/{quote(path)}", ok_missing=True)
    return body, content_type


def export(folder):
    os.makedirs(os.path.join(folder, "files"), exist_ok=True)
    found, gone, n = buckets(), 0, 0
    with open(os.path.join(folder, "buckets.json"), "w") as out:
        json.dump(found, out)
    with open(os.path.join(folder, "index.jsonl"), "w") as index:
        for b in found:
            for path, mimetype in files(b["id"]):
                data, content_type = read_file(b["id"], path)
                if data is None:  # deleted between the list and the read
                    gone += 1
                    continue
                name = f"files/{n}"
                with open(os.path.join(folder, name), "wb") as out:
                    out.write(data)
                index.write(json.dumps({
                    "bucket": b["id"], "path": path, "file": name, "bytes": len(data),
                    "sha256": hashlib.sha256(data).hexdigest(), "contentType": mimetype or content_type,
                }) + "\n")
                n += 1
    print(f"{n} file(s) from {len(found)} bucket(s)" + (f", {gone} deleted while copying" if gone else ""))


def count():
    print(sum(1 for b in buckets() for _ in files(b["id"])))


def lines(name):
    with open(name) as f:
        return [line.rstrip("\n") for line in f if line.strip()]


def import_(folder, pending_file, referenced_file, deleted_file):
    """pending: "<path>|t or f (folder)" still queued for deletion. referenced: paths a row points at.
    deleted: account IDs on the deletion list. A file a row still points at is always put back."""
    referenced = set(lines(referenced_file))
    deleted = set(lines(deleted_file))
    queued, folders = set(), []
    for line in lines(pending_file):
        path, is_folder = line.rsplit("|", 1)
        if is_folder == "t":
            folders.append(path)
        else:
            queued.add(path)

    def stays_gone(path):
        if path in referenced:
            return False
        return path in queued or path.split("/", 1)[0] in deleted or any(path.startswith(f) for f in folders)

    with open(os.path.join(folder, "buckets.json")) as f:
        saved = json.load(f)
    with open(os.path.join(folder, "index.jsonl")) as f:
        entries = [json.loads(line) for line in f if line.strip()]
    have = {b["id"] for b in buckets()}
    for b in saved:
        if b["id"] not in have:
            request("POST", "/bucket", {
                "id": b["id"], "name": b["name"], "public": b.get("public", False),
                "file_size_limit": b.get("file_size_limit"), "allowed_mime_types": b.get("allowed_mime_types"),
            })
    put, left = [], 0
    try:
        for e in entries:
            if stays_gone(e["path"]):
                left += 1
                continue
            with open(os.path.join(folder, e["file"]), "rb") as f:
                data = f.read()
            request("POST", f"/object/{urllib.parse.quote(e['bucket'], safe='')}/{quote(e['path'])}", data,
                    {"content-type": e["contentType"] or "application/octet-stream"})
            put.append(e)
            back, _ = read_file(e["bucket"], e["path"])
            if back is None or hashlib.sha256(back).hexdigest() != e["sha256"]:
                raise StoreError("a file read back from the store differs from the backup")
    except Exception:
        # Take back what this run put there, so the store is empty again and the restore can be repeated.
        for e in put:
            try:
                request("DELETE", f"/object/{urllib.parse.quote(e['bucket'], safe='')}", {"prefixes": [e["path"]]})
            except StoreError:
                print("WARNING: a restored file could not be removed again; empty the photo store by hand", file=sys.stderr)
        raise
    print(f"{len(put)} file(s) put back, {left} of deleted people or deleted rows left out")


if __name__ == "__main__":
    commands = {"export": export, "count": count, "import": import_}
    try:
        commands[sys.argv[1]](*sys.argv[2:])
    except StoreError as e:
        print(f"STOP: {e}", file=sys.stderr)
        sys.exit(1)
