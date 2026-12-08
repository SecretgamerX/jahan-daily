#!/usr/bin/env python3
"""Save Jahan's progress from Firebase to progress.json (next to tools/), for report.py.
  python3 tools/fetch_progress.py DOC_ID          # download from Firestore
  python3 tools/fetch_progress.py --stdin         # read the Firestore document JSON from stdin
"""
import json, os, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://firestore.googleapis.com/v1/projects/star-catcher-891e9/databases/(default)/documents/jahanday/"
if sys.argv[1] == "--stdin":
    doc = json.load(sys.stdin)
else:
    with urllib.request.urlopen(URL + sys.argv[1], timeout=30) as r:
        doc = json.load(r)
data = json.loads(doc["fields"]["data"]["stringValue"])
json.dump(data, open(os.path.join(ROOT, "progress.json"), "w"), ensure_ascii=False)
print("ok", len(data.get("days", {})), "days, updated", doc.get("updateTime"))
