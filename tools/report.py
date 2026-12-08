#!/usr/bin/env python3
"""Daily and weekly money reports for Jahan's Day.

Same rules as the page (app.js):
  workout done right 20c, not quite 10c; homework done 15c; approved paid jobs at their price;
  weeks run Friday-Thursday and alternate Dad / Mom from 2026-12-04 (Dad);
  each week the first 2 missed workout days are free, each extra miss is -5c.

Usage:
  python3 tools/report.py daily  [YYYY-MM-DD]   -> report for that day (default: today, Toronto)
  python3 tools/report.py week   [YYYY-MM-DD]   -> report for the Fri-Thu week containing that day
  python3 tools/report.py mom-due [YYYY-MM-DD]  -> prints "yes" if that day is the Thursday that ends a Mom week
Prints JSON: {"subject": ..., "text": ..., "html": ...}
"""
import json, sys, os, html
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
START = date(2026, 12, 8)
ANCHOR = date(2026, 12, 4)
FREE, PENALTY = 2, 5
EXERCISES = "40 jumping jacks, 29 push-ups, 1-minute plank, 10 squats"


def today():
    return datetime.now(ZoneInfo("America/Toronto")).date()


def load():
    p = os.path.join(ROOT, "progress.json")
    if not os.path.exists(p):
        return {"days": {}, "weeksPaid": {}}
    return json.load(open(p, encoding="utf-8"))


def week_start(d):
    return d - timedelta(days=(d.weekday() - 4) % 7)  # Friday


def owner(ws):
    return "Dad" if ((ws - ANCHOR).days // 7) % 2 == 0 else "Mom"


def money(c):
    s = f"${abs(c)/100:.2f}"
    return ("-" if c < 0 else "") + s


def wcents(d):
    st = (d.get("workout") or {}).get("status")
    return 20 if st == "right" else 10 if st == "notquite" else 0


def wdone(d):
    return (d.get("workout") or {}).get("status") in ("done", "right", "notquite")


def hcents(d):
    return 15 if (d.get("homework") or {}).get("done") else 0


def ccents(d):
    return sum(p["cents"] for p in d.get("paid", []) if p.get("status") == "ok")


def week(P, ws, asof):
    """asof = the day being reported; days up to and including asof are 'ended' (report runs at bedtime)."""
    days = []
    r = dict(ws=ws, we=ws + timedelta(days=6), owner=owner(ws), workout=0, homework=0, chores=0, misses=0, missed=[])
    for i in range(7):
        d = ws + timedelta(days=i)
        if d < START or d > asof:
            continue
        x = P["days"].get(d.isoformat(), {})
        r["workout"] += wcents(x); r["homework"] += hcents(x); r["chores"] += ccents(x)
        if not wdone(x):
            r["misses"] += 1; r["missed"].append(d)
        days.append(d)
    r["days"] = days
    r["penalty"] = max(0, r["misses"] - FREE) * PENALTY
    r["total"] = r["workout"] + r["homework"] + r["chores"] - r["penalty"]
    # Dad always pays the workout money (less missed-workout penalties), at both homes.
    # Homework and jobs are paid by the parent he is with that week.
    r["workout_net"] = r["workout"] - r["penalty"]
    r["dad_pays"] = r["workout_net"] + (r["homework"] + r["chores"] if r["owner"] == "Dad" else 0)
    r["mom_pays"] = r["homework"] + r["chores"] if r["owner"] == "Mom" else 0
    return r


def wtext(x):
    w = x.get("workout") or {}
    st = w.get("status")
    by = f", signed by {w['ratedBy']}" if w.get("ratedBy") and st in ("right", "notquite") else ""
    return {"right": "done right (+20¢)", "notquite": "done, not quite right (+10¢)",
            "done": "finished, waiting for a parent check (0¢ until checked)"}.get(st, "not done").replace(")", by + ")", 1) if by else {"right": "done right (+20¢)", "notquite": "done, not quite right (+10¢)",
            "done": "finished, waiting for a parent check (0¢ until checked)"}.get(st, "not done")


def day_lines(P, d):
    x = P["days"].get(d.isoformat(), {})
    h = x.get("homework") or {}
    lines = [f"Workout: {wtext(x)}"]
    if h.get("done"):
        lines.append(f"Homework: done, {h.get('correct')}/{h.get('total')} right (+15¢)")
        if h.get("missed"):
            lines.append("  Missed questions: " + "; ".join(m["q"] for m in h["missed"]))
    else:
        lines.append("Homework: not done")
    ok = [p for p in x.get("paid", []) if p.get("status") == "ok"]
    pend = [p for p in x.get("paid", []) if p.get("status") == "pending"]
    lines.append("Paid jobs: " + (", ".join(f"{p['name']} ({money(p['cents'])})" for p in ok) or "none"))
    if pend:
        lines.append("Waiting for a parent OK: " + ", ".join(f"{p['name']} ({money(p['cents'])})" for p in pend))
    daily = [k for k, v in ((x.get("chores") or {}).get("daily") or {}).items() if v]
    lines.append(f"Every-day jobs ticked: {len(daily)}")
    return lines, (h.get("writing") or "").strip(), wcents(x) + hcents(x) + ccents(x)


def to_html(title, blocks):
    out = [f"<h2 style='font-family:sans-serif'>{html.escape(title)}</h2>"]
    for b in blocks:
        if b.startswith("## "):
            out.append(f"<h3 style='font-family:sans-serif;margin-bottom:4px'>{html.escape(b[3:])}</h3>")
        elif b.startswith("> "):
            out.append(f"<blockquote style='font-family:sans-serif;background:#fffbea;padding:10px;border-radius:8px;margin:6px 0'>{html.escape(b[2:])}</blockquote>")
        else:
            out.append(f"<div style='font-family:sans-serif;margin:2px 0'>{html.escape(b)}</div>")
    return "\n".join(out)


def daily(P, d):
    ws = week_start(d)
    w = week(P, ws, d)
    lines, writing, cents = day_lines(P, d)
    who = "Dad's" if w["owner"] == "Dad" else "Mom's"
    blocks = [f"## {d.strftime('%A %B')} {d.day}"] + lines
    if writing:
        blocks += ["Writing:", "> " + writing]
    blocks += [f"Earned today: {money(cents)}",
               f"## This week ({ws:%b} {ws.day} – {w['we']:%b} {w['we'].day}, {who} week)",
               f"Workouts {money(w['workout'])} · Homework {money(w['homework'])} · Jobs {money(w['chores'])}",
               f"Missed workouts so far: {w['misses']} (2 free) · Penalty {money(-w['penalty']) if w['penalty'] else '$0.00'}",
               f"Week total so far: {money(w['total'])}",
               f"Dad pays: {money(w['dad_pays'])} (all workout money{' + homework and jobs' if w['owner'] == 'Dad' else ''})"
               + (f" · Mom pays: {money(w['mom_pays'])} (homework and jobs)" if w["owner"] == "Mom" else "")]
    title = f"Jahan's day – {d:%a %b} {d.day}: {money(cents)} earned, week {money(w['total'])}"
    return {"subject": title, "text": "\n".join(b.lstrip('#> ') for b in blocks), "html": to_html(title, blocks)}


def weekly(P, d):
    ws = week_start(d)
    w = week(P, ws, d)
    who = "Dad" if w["owner"] == "Dad" else "Mom"
    blocks = [f"Week of {ws:%A %B} {ws.day} to {w['we']:%A %B} {w['we'].day} ({'with ' + who})",
              f"Daily workout: {EXERCISES}. Pays 20¢ done right, 10¢ not quite. 2 missed days a week are free, then -5¢ each. Workout money is always paid by Dad.",
              "Homework: 15¢ a day. Jobs: the price on the list, after a parent signs OK. Homework and jobs are paid by the parent he is with that week."]
    for day in w["days"]:
        lines, writing, cents = day_lines(P, day)
        blocks += [f"## {day:%A %B} {day.day} · {money(cents)}"] + lines
        if writing:
            blocks += ["> " + writing]
    blocks += ["## Totals",
               f"Workouts: {money(w['workout'])}", f"Homework: {money(w['homework'])}", f"Jobs: {money(w['chores'])}",
               f"Missed workouts: {w['misses']} (2 free), penalty {money(-w['penalty']) if w['penalty'] else '$0.00'}",
               f"Total Jahan earned this week: {money(w['total'])}",
               "## Who pays",
               f"Workouts (always paid by Dad, at both homes): {money(w['workout_net'])}"]
    if who == "Mom":
        blocks += [f"Mom pays (homework + jobs this week): {money(w['mom_pays'])}",
                   f"Dad pays (workouts): {money(w['dad_pays'])}"]
        title = f"Jahan's week {ws:%b} {ws.day}–{w['we']:%b} {w['we'].day}: Mom pays {money(w['mom_pays'])}"
    else:
        blocks += [f"Dad pays (workouts + homework + jobs): {money(w['dad_pays'])}"]
        title = f"Jahan's week {ws:%b} {ws.day}–{w['we']:%b} {w['we'].day}: {money(w['total'])} earned"
    return {"subject": title, "text": "\n".join(b.lstrip('#> ') for b in blocks), "html": to_html(title, blocks)}


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "daily"
    d = date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else today()
    P = load()
    if mode == "mom-due":
        print("yes" if d.weekday() == 3 and owner(week_start(d)) == "Mom" else "no")
    elif mode == "week":
        print(json.dumps(weekly(P, d), ensure_ascii=False, indent=1))
    else:
        print(json.dumps(daily(P, d), ensure_ascii=False, indent=1))
