#!/usr/bin/env python3
"""Checks a Slack export file (JSON Lines) against docs/slack-data-fetch-prompt.md. Usage: check_slack_export.py file.jsonl"""
import json, re, sys
from datetime import datetime, timezone, timedelta

KEYS = ["channel", "message_ts", "posted_at_ist", "author", "author_is_bot", "text", "fields", "permalink", "reactions", "replies", "notes"]
REPLY_KEYS = ["message_ts", "posted_at_ist", "author", "text"]
IST = timezone(timedelta(hours=5, minutes=30))

def main(path):
    problems, seen, times = [], set(), []
    lines = [l for l in open(path, encoding="utf-8").read().split("\n")]
    if lines and lines[-1] == "": lines.pop()
    for n, line in enumerate(lines, 1):
        if not line.strip():
            problems.append(f"line {n}: blank line"); continue
        try: o = json.loads(line)
        except Exception as e: problems.append(f"line {n}: not JSON ({e})"); continue
        if list(o.keys()) != KEYS: problems.append(f"line {n}: keys are {list(o.keys())}, expected {KEYS}")
        ts = o.get("message_ts")
        if ts in seen: problems.append(f"line {n}: duplicate message_ts {ts}")
        seen.add(ts)
        if not re.fullmatch(r"\d+\.\d+", str(ts)): problems.append(f"line {n}: message_ts {ts!r} is not a Slack timestamp")
        try:
            t = datetime.fromisoformat(o["posted_at_ist"]); times.append(t)
            if t.utcoffset() != timedelta(hours=5, minutes=30): problems.append(f"line {n}: posted_at_ist is not +05:30")
            if abs(t.timestamp() - float(ts)) > 2: problems.append(f"line {n}: posted_at_ist does not match message_ts")
        except Exception: problems.append(f"line {n}: bad posted_at_ist {o.get('posted_at_ist')!r}")
        if not isinstance(o.get("fields"), dict): problems.append(f"line {n}: fields must be an object")
        for r in o.get("reactions") or []:
            if set(r) != {"emoji", "users"}: problems.append(f"line {n}: bad reaction {r}")
        for r in o.get("replies") or []:
            if list(r.keys()) != REPLY_KEYS: problems.append(f"line {n}: bad reply keys {list(r.keys())}")
    order = [json.loads(l)["message_ts"] for l in lines if l.strip().startswith("{")]
    if order != sorted(order, key=float): problems.append("lines are not sorted by message_ts")
    month = re.search(r"(\d{4})-(\d{2})", path)
    if month and times:
        y, m = int(month.group(1)), int(month.group(2))
        out = [t for t in times if (t.astimezone(IST).year, t.astimezone(IST).month) != (y, m)]
        if out: problems.append(f"{len(out)} message(s) fall outside {y}-{m:02d} in IST, first: {out[0].isoformat()}")
    print(f"{path}: {len(lines)} messages, {sum(1 for l in lines if l.strip() and json.loads(l).get('replies'))} with replies"
          + (f", {times[0].isoformat()} to {times[-1].isoformat()}" if times else ""))
    for p in problems[:30]: print("  PROBLEM:", p)
    print("OK" if not problems else f"{len(problems)} problem(s)")
    return 1 if problems else 0

if __name__ == "__main__":
    if len(sys.argv) != 2: sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
