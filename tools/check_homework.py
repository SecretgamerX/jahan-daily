#!/usr/bin/env python3
"""Check homework files: python3 tools/check_homework.py homework/2026-12-12.json [...]"""
import json, sys
ok = True
for f in sys.argv[1:]:
    try:
        h = json.load(open(f, encoding="utf-8"))
        assert h["date"] in f, "date must match file name"
        qs = [q for s in h["sections"] for q in s["questions"]]
        assert 10 <= len(qs) <= 14, f"{len(qs)} questions (want 10-14)"
        ids = set()
        for q in qs:
            assert q["id"] not in ids, "duplicate id " + q["id"]; ids.add(q["id"])
            assert len(q["choices"]) == 4 and len(set(q["choices"])) == 4, "need 4 different choices: " + q["q"]
            assert isinstance(q["answer"], int) and 0 <= q["answer"] < 4, "bad answer index: " + q["q"]
            assert q.get("explain") and q.get("topic"), "explain and topic required: " + q["q"]
        w = h["writing"]; assert w["lang"] in ("en", "fr") and w["prompt"] and 15 <= w["minWords"] <= 35
        print("OK", f, len(qs), "questions")
    except Exception as e:
        ok = False; print("FAIL", f, e)
sys.exit(0 if ok else 1)
