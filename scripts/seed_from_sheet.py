"""
Build db/seed/seed.sql for local testing.

Inputs (both exports of real Wint CX files):
  --structure  team structure xlsx (Name, Level, Primary Role / Team, Channel / Assignment)
  --roster     'CX Team Essentials' xlsx export (tab 'Roster CX Team'), or
  --snapshot   the text snapshot of the same tab pulled from Google Sheets (db/seed/roster-snapshot.txt)
  --from/--to  date range to load (inclusive)

The real 9:40 AM sync is out of scope for this project; this script only mimics it
so the local database has realistic rows. Parsing rules match the plan doc.
"""
import argparse, csv, datetime as dt, os, re, openpyxl

ap = argparse.ArgumentParser()
ap.add_argument("--structure", required=True)
ap.add_argument("--roster", help="CX Team Essentials xlsx export (tab Roster CX Team)")
ap.add_argument("--snapshot", help="db/seed/roster-snapshot.txt, pulled straight from the Google Sheet (use instead of --roster)")
ap.add_argument("--from", dest="d0", default="2026-09-30")
ap.add_argument("--to", dest="d1", default="2026-10-10")
ap.add_argument("--out", default="db/seed/seed.sql")
a = ap.parse_args()
if bool(a.roster) == bool(a.snapshot):
    ap.error("give exactly one of --roster or --snapshot")
D0, D1 = dt.date.fromisoformat(a.d0), dt.date.fromisoformat(a.d1)

# ---------------- people ----------------
TEAM = {"CX Manager": None, "Senior Team Lead": "leadership", "Team Lead": "tl", "Senior QA": "quality",
        "QA Associate": "quality", "CX Operations": "operations", "CX IR Associate": "ir"}
LEVEL = {"Leadership": "L5", "Management": None}
# roster spelling -> name in the structure file
ALIAS = {"Sundarr": "Sundar", "Anjali": "Anjali Arvind Kumar", "Ekdant": "Ekdant Tomar", "Bhavana": "Bhavana Patil",
         "Priya Darshini": "Priyadharshini", "Pooja HB": "Pooja", "Sneha R S": "Sneha", "Hasan": "Hassan",
         "Priyam Agarwal": "Priyam", "Hillol Das": "Hillol", "Shreya Sankaran": "Shreya", "Santosh Kumar Gandhe": "Santosh",
         "Aishwarya Gupta": "Aishwarya", "Rhythum Singhal": "Rhythm", "Kashvi Sethi": "Kashvi",
         "Suchinth K Shivaram": "Suchint", "Roopasree": "Roopashree", "Amith": "Amit", "Nitya Sharma": "Nitya",
         "Nityaa": "Nityaa Chaturvedi", "Suchinth": "Suchint", "Rhythum": "Rhythm", "Dhanush": "Dhanush N C", "Nishant Raj": "Nishant", "Arpit Jaggi": "Arpit", "Dhanush N C": "Dhanush N C"}
PODS = {   # TL -> IRs in their pod (from the team mapping sheet)
    'Harsh': ['Bhavika', 'Dhanush N C', 'Santosh', 'Pavithra', 'Karan', 'Shubhangini', 'Anjali Arvind Kumar'],
    'Yashika': ['Aksa', 'Sahana', 'Priyam', 'Shreya', 'Bhavna Sharma', 'Aditya', 'Anisto', 'Nityaa Chaturvedi'],
    'Kriti': ['Anwesha', 'Sneha', 'Divya', 'Aishwarya', 'Nitya', 'Nishant', 'Ekdant Tomar'],
    'Puja': ['Pooja', 'Ashwitha', 'Bhavana Patil', 'Charchita', 'Hillol', 'Priti', 'Sai'],
    'Sundar': ['Nirmiti', 'Priyadharshini', 'Suchint', 'Kashvi', 'Tushar', 'Roopashree', 'Rhythm'],
    'Vedant': ['Elton', 'Viraj', 'Hassan', 'Anushka', 'Devansh', 'Arpit'],
}
RESIGNED = {"anusha"}     # still on old roster sheets; skipped so the sync never recreates them
ROTATION = {"Harsh", "Yashika", "Puja", "Vedant", "Sundar", "Kriti"}

people = {}   # name -> dict
ws = openpyxl.load_workbook(a.structure, data_only=True).active
for name, level, role, channel in ws.iter_rows(min_row=2, values_only=True):
    if not name or TEAM.get(role) is None:
        continue          # Apoorv (manager) is not stored
    people[name] = dict(name=name, level=LEVEL.get(level, level), team=TEAM[role],
                        calling=(channel or "").startswith("Calling"), aliases=set())
# On the roster but missing from the structure file: keep them so their rows load.
for extra, team, level in [("Vaibhavi", "lnd", None), ("Anisto", "ir", "L1")]:
    people.setdefault(extra, dict(name=extra, level=level, team=team, calling=False, aliases=set()))
for r, n in ALIAS.items():
    if r != n: people[n]["aliases"].add(r)

# ---------------- roster ----------------
CH_TL = {"bot": "chat", "email": "email", "emails": "email", "calls": "calls", "orm": "orm"}
STATUS_BY_FILL = {"FFFF0000": "leave", "FF00FF00": "half_day", "FFFFFF00": "extra_day",
                  "FFEAD1DC": "sabbatical", "FFFF9900": "maternity"}
def norm(x): return re.sub(r"\s+", " ", x).strip().lower()

def cell_entry(person, team, d, v, color, spellings):
    """One roster cell -> (name, date, shift, status, availability, late, channels, note).
    v is the cell text (None or blank = week off); color is the cell fill as ARGB."""
    if not (isinstance(v, str) and v.strip()):
        return (person, d, "standard", "week_off", "full", False, [], None)
    t = v.strip(); low = t.lower()
    shift = "12_to_9" if "12-9" in t else "standard"
    avail = "first_half" if re.search(r"1st half|first half", low) else "second_half" if re.search(r"2nd half|second half", low) else "full"
    status = STATUS_BY_FILL.get(color, "working")
    if status == "leave" and avail != "full": status = "half_day"
    if avail != "full" and status == "working": status = "half_day"
    rest = t
    for sp in sorted(spellings, key=len, reverse=True):
        if norm(t).startswith(norm(sp)):
            rest = re.sub(r"\s+", " ", t)[len(sp):]
            break
    toks = re.findall(r"[A-Za-z]+", re.sub(r"\(12-9\)|avl in (1st|2nd|first|second) half", " ", rest, flags=re.I))
    late = any(x in ("L", "EL") for x in toks)
    chans = []
    if team == "tl":
        for p in re.findall(r"\((.*?)\)", t):
            for x in re.split(r"[,&/]", p):
                x = x.strip().lower()
                if x in CH_TL: chans.append(CH_TL[x])
    elif team == "ir":
        for x in toks:
            u = x.upper()
            if u in ("E", "EL"): chans.append("email")
            elif u == "C": chans.append("calls")
            elif u == "SIP": chans.append("sip")
            elif u == "ORM": chans.append("orm")
            elif u.startswith("REPAY"): chans.append("repayment")
            elif u == "BOT": chans.append("chat")
        if not chans and status in ("working", "extra_day", "half_day"):
            chans = ["chat"]   # untagged IRs sit on the chat (bot) queue
    if status in ("leave", "sabbatical", "maternity", "week_off"): chans = []
    note = "Swap" if "swap" in low else None
    return (person, d, shift, status, avail, late, sorted(set(chans)), note)

entries = []  # (name, date, shift, status, availability, late, channels, note)

if a.snapshot:
    FILL = {"R": "FFFF0000", "L": "FF00FF00", "Y": "FFFFFF00", "P": "FFEAD1DC"}
    days = [D0 + dt.timedelta(days=k) for k in range((D1 - D0).days + 1)]
    for line in open(a.snapshot, encoding="utf-8"):
        if line.startswith("#") or not line.strip():
            continue
        person, spellings, cells = line.rstrip("\n").split("|")
        cells = cells.split("~")
        if person not in people:
            raise SystemExit(f"Snapshot person not in people: {person!r}")
        if len(cells) != 11:
            raise SystemExit(f"{person}: expected 11 cells, got {len(cells)}")
        snap_days = [dt.date(2026, 9, 30) + dt.timedelta(days=k) for k in range(11)]
        for d, c in zip(snap_days, cells):
            if not (D0 <= d <= D1): continue
            text, _, col = c.partition("@")
            if text == "-": continue      # not on the roster yet
            entries.append(cell_entry(person, people[person]["team"], d, text, FILL.get(col, ""), spellings.split(",")))
else:
    wb = openpyxl.load_workbook(a.roster, data_only=True)
    rs = wb["Roster CX Team"]

    def fill(c):
        f = c.fill
        if not f or not f.fill_type or f.fgColor.type != "rgb":
            return ""
        return str(f.fgColor.rgb).upper()

    # locate every Mon..Sun block that overlaps the range
    blocks = []
    for row in rs.iter_rows():
        for c in row:
            v = c.value
            if isinstance(v, dt.datetime) and v.weekday() == 0:
                nxt = rs.cell(c.row, c.column + 6).value
                if isinstance(nxt, dt.datetime) and (nxt.date() - v.date()).days == 6:
                    if v.date() <= D1 and nxt.date() >= D0:
                        blocks.append((c.row, c.column, v.date()))

    KNOWN = sorted(list(people) + list(ALIAS), key=len, reverse=True)
    def match_name(t):
        """Longest known roster spelling the cell starts with -> (canonical name, spelling)."""
        nt = norm(t)
        for k in KNOWN:
            if nt.startswith(norm(k)):
                return ALIAS.get(k, k), k
        raise SystemExit(f"Unknown roster name: {t!r}")

    for r0, c0, monday in blocks:
        r = r0 + 2
        while r <= rs.max_row:
            first = rs.cell(r, c0).value
            if isinstance(first, (int, float)) or isinstance(first, dt.datetime):
                break            # headcount row or next block
            name_cell = next((rs.cell(r, c0 + k).value for k in range(7) if isinstance(rs.cell(r, c0 + k).value, str) and rs.cell(r, c0 + k).value.strip()), None)
            if name_cell and norm(name_cell).split(" ")[0] in RESIGNED:
                r += 1; continue
            if name_cell:
                person, spelled = match_name(name_cell)
                team = people[person]["team"]
                for k in range(7):
                    d = monday + dt.timedelta(days=k)
                    if not (D0 <= d <= D1): continue
                    cell = rs.cell(r, c0 + k)
                    entries.append(cell_entry(person, team, d, cell.value, fill(cell), [spelled]))
            r += 1

def q(s): return "NULL" if s is None else "'" + str(s).replace("'", "''") + "'"
out = ["-- Generated by scripts/seed_from_sheet.py. Local testing data only.",
       f"-- Roster range {D0} to {D1}.", "begin;",
       "truncate tl_slots, roster_assignments, roster_entries, people restart identity cascade;"]
for p in sorted(people.values(), key=lambda p: (["leadership","tl","quality","operations","lnd","ir"].index(p["team"]), p["name"])):
    fixed = p["team"] not in ("ir", "tl")
    out.append("insert into people (name, aliases, level, team, is_calling_team, in_slot_rotation, week_off_type, fixed_week_off_days) values "
               f"({q(p['name'])}, {q('{' + ','.join(sorted(p['aliases'])) + '}')}, {q(p['level'])}, {q(p['team'])}, "
               f"{str(p['calling']).lower()}, {str(p['name'] in ROTATION).lower()}, {q('fixed' if fixed else 'rotating')}, {q('{6,7}') if fixed else 'NULL'});")
for tl, irs in PODS.items():
    out.append(f"update people set tl_id = (select id from people where name = {q(tl)}) where name in (" + ", ".join(q(n) for n in sorted(irs)) + ");")
for (n, d, shift, status, avail, late, chans, note) in entries:
    out.append("insert into roster_entries (person_id, date, shift, status, availability, is_late, note, synced_at) values "
               f"((select id from people where name = {q(n)}), {q(d)}, {q(shift)}, {q(status)}, {q(avail)}, {str(late).lower()}, {q(note)}, now());")
    for ch in chans:
        out.append("insert into roster_assignments (entry_id, date, channel) values "
                   f"((select e.id from roster_entries e join people p on p.id = e.person_id where p.name = {q(n)} and e.date = {q(d)}), {q(d)}, {q(ch)});")
# Slack profile pictures (db/seed/avatars.csv: person, avatar_url)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "db", "seed", "avatars.csv")) as f:
    for r in csv.DictReader(f):
        out.append(f"update people set avatar_url = {q(r['avatar_url'])} where name = {q(r['person'])};")
out.append("commit;")
open(a.out, "w").write("\n".join(out) + "\n")
print(f"{len(people)} people, {len(entries)} roster rows, {sum(len(e[6]) for e in entries)} assignments -> {a.out}")
