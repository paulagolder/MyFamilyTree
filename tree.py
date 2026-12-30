#!/usr/bin/env python3
"""tree.py - MyFamilyTree-Browser: a person's family as a chart of boxes.

    python3 tree.py     # listens on http://localhost:9505 and opens it in the browser
    python3 tree.py --no-browser     # without opening it (on the Geekom, Caddy makes it http://tree.localhost)

Started again while it's running, it just opens the page. The first time, it adds itself to the
computer's menu of programs (add_to_menu()), so it can be started from there without a terminal.

The family trees are Gramps's own: each is a folder in the folder of Gramps's trees (the one the
newest Gramps uses, as its gramps.ini says, or as settings.json in ~/Documents/MyFamilyTree sets
it: gramps_folders()) with its name in name.txt and its people, families and events in sqlite.db, each record as JSON (Gramps 6), or
in a tree Gramps 6 hasn't opened yet, pickled as Gramps 5 kept them (read as plain data only).
They're only ever read (SQLite read-only), at each visit, so a change made in Gramps shows when
the page is reloaded, even with Gramps open. The page (index.html, tree.css, tree.js) does the
choosing and drawing; this sends it a tree's people and families. What it makes is kept in
~/Documents/MyFamilyTree (never in Gramps): the charts saved by name (charts.json), a copy of
them as they were each day they changed (backups/), and the saved pictures (pictures/).

Serves
    /                 the page, with tree.css, tree.js and its icon
    /api/trees        [{"id": folder, "name", "people", "changed": "2026-12-24"}], newest first
    /api/tree?id=...  {"name", "people": {handle: {"id", "name", "given", "surname", "gender", "born", "died",
                        "families", "parents"}}, "families": {handle: {"father", "mother",
                        "children", "married"}}}; born, died and married as {"kind": "b.", "date",
                        "order"} (order: 19230303 for 3 Mar 1923, to sort by; 0 if unknown)
                        or null (a baptism stands in for a birth, a burial for a death)
    /api/about        [[fact, value], ...]: the version, the folders and the counts, for About
    /api/charts       GET: the saved charts, [{"name", "tree", "root", "start", "excluded",
                        "open", "single", "ups", "swapped", "moves", "marks", "look", "saved"}] by name; POST one: saved under its name (replacing one
                        of that name); DELETE ?name=...: removed
    /api/picture      POST ?name=...: a PNG, kept as pictures/<name>.png (replacing one of that name)
    /api/stop         POST, with an X-MyFamilyTree header (which another website's page can't send): stops
"""

import io
import json
import os
import pickle
import platform
import re
import sqlite3
import subprocess
import sys
import threading
import time
import unicodedata
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

VERSION, RELEASED = "1.00", "2026-12-25"
PORT = 9505
HERE = Path(__file__).resolve().parent
FILES_DIR = Path.home() / "Documents/MyFamilyTree"     # what the page makes, kept out of git
SETTINGS = FILES_DIR / "settings.json"     # where the trees are, if not where Gramps says (below)
CHARTS = FILES_DIR / "charts.json"                        # the charts saved by name
BACKUPS = FILES_DIR / "backups"     # charts.json as it was before each day's first change, 60 kept
PICTURES = FILES_DIR / "pictures"                         # the charts saved as pictures
MENU = FILES_DIR / "menu.txt"     # the folder and Python the menu entry was made for, so it's made once
GEDCOM = FILES_DIR / "GEDCOM"           # GEDCOM files put there, read as trees too (unless settings.json says)
charts_lock = threading.Lock()
FILES = {
    "/": (HERE / "index.html", "text/html; charset=utf-8"),
    "/tree.css": (HERE / "tree.css", "text/css; charset=utf-8"),
    "/tree.js": (HERE / "tree.js", "text/javascript; charset=utf-8"),
    "/myfamilytree.svg": (HERE / "myfamilytree.svg", "image/svg+xml"),
    "/help.txt": (HERE / "help.txt", "text/plain; charset=utf-8"),
}

# Gramps's event types (gramps.gen.lib.EventType) and date modifiers and qualities (Date)
MARRIAGE, BIRTH, DEATH, BAPTISM, BURIAL, CHRISTEN = 1, 12, 13, 15, 19, 22
STAND_INS = {BIRTH: [(BIRTH, "b."), (BAPTISM, "bap."), (CHRISTEN, "chr.")],
             DEATH: [(DEATH, "d."), (BURIAL, "bur.")]}
BEFORE, AFTER, ABOUT, RANGE, SPAN, TEXT_ONLY, FROM, TO = 1, 2, 3, 4, 5, 6, 7, 8
MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def settings():
    """settings.json: {"gramps": a folder of Gramps's trees, or a list of them, "gedcom": a folder},
    either left out to have it found; {} if there's none (or it can't be read)."""
    try:
        found = json.loads(SETTINGS.read_text(encoding="utf-8"))
        return found if isinstance(found, dict) else {}
    except (OSError, ValueError):
        return {}


def gramps_settings():
    """Each gramps.ini of each Gramps there has been here (in gramps51/, gramps60/ and so on, in its
    settings folder on Linux, Windows or a Mac, or in Flatpak or Snap), newest Gramps first."""
    home, env = Path.home(), os.environ
    places = [Path(env["GRAMPSHOME"]) / "gramps" if env.get("GRAMPSHOME") else None,
              Path(env.get("XDG_CONFIG_HOME") or home / ".config") / "gramps", home / ".gramps",
              Path(env["APPDATA"]) / "gramps" if env.get("APPDATA") else None,
              Path(env["LOCALAPPDATA"]) / "gramps" if env.get("LOCALAPPDATA") else None,
              home / "Library/Application Support/gramps",
              home / ".var/app/org.gramps_project.Gramps/config/gramps",
              *(home / "snap/gramps/current").glob(".config/gramps"), *(home / "snap/gramps/current").glob(".gramps")]
    found = [ini for place in places if place for ini in place.glob("gramps[0-9]*/gramps.ini")]
    return sorted(found, key=lambda ini: int(re.sub(r"\D", "", ini.parent.name) or 0), reverse=True)


def gramps_folders():
    """The folders of Gramps's family trees, and how they were found: as settings.json has them,
    else the folder the newest Gramps uses (its path='...' in gramps.ini: as chosen in its
    Preferences, or, commented out, its own), else the usual places that are there."""
    given = settings().get("gramps")
    if given:
        return [Path(f).expanduser() for f in ([given] if isinstance(given, str) else given)], f"set in {SETTINGS}"
    for ini in gramps_settings():
        try:
            path = re.search(r"^\[database\][^[]*?^(?:;;)?path='([^']*)'", ini.read_text(encoding="utf-8"), re.M | re.S)
        except OSError:
            continue
        folder = path and Path(path[1].replace("\\\\", "\\"))     # Windows's C:\\Users written doubled
        if folder and folder.is_dir():
            return [folder], f"as Gramps {ini.parent.name[6:7]}.{ini.parent.name[7:]} has it, in {ini}"
    home, env = Path.home(), os.environ
    usual = [Path(env.get("XDG_DATA_HOME") or home / ".local/share") / "gramps/grampsdb", home / ".gramps/grampsdb",
             *(Path(env[v]) / "gramps/grampsdb" for v in ("APPDATA", "LOCALAPPDATA") if env.get(v)),
             home / "Library/Application Support/gramps/grampsdb"]
    usual = [f for f in usual if f.is_dir()][:1]
    return usual, "where Gramps usually keeps them" if usual else "none found where Gramps usually keeps them"


def gedcom_folder():
    """Where the GEDCOM files are: as settings.json has it, else GEDCOM in FILES_DIR."""
    given = settings().get("gedcom")
    return Path(given).expanduser() if isinstance(given, str) and given else GEDCOM


def gramps_trees():
    """Each Gramps tree's folder by its id (the folder's name; the first of that name, if two)."""
    found = {}
    for top in gramps_folders()[0]:
        for folder in sorted(top.iterdir()) if top.is_dir() else []:
            found.setdefault(folder.name, folder)
    return found


def trees():
    """Gramps's trees and the GEDCOM files, newest first; a GEDCOM file's id is ged: and its name."""
    found = []
    for folder in gramps_trees().values():
        db_file, name_file = folder / "sqlite.db", folder / "name.txt"
        if not (db_file.is_file() and name_file.is_file()):
            continue
        try:
            with connect(folder) as db:
                people = db.execute("select count(*) from person").fetchone()[0]
        except sqlite3.Error:
            continue
        found.append({"id": folder.name, "name": name_file.read_text().strip(), "people": people,
                      "changed": time.strftime("%Y-%m-%d", time.localtime(db_file.stat().st_mtime)),
                      "time": db_file.stat().st_mtime})
    ged = gedcom_folder()
    for path in sorted(ged.glob("*.[gG][eE][dD]")) if ged.is_dir() else []:
        try:
            people = len(gedcom_file(path)["people"])
        except (OSError, UnicodeDecodeError, ValueError):
            continue
        found.append({"id": "ged:" + path.name, "name": path.name, "people": people,
                      "changed": time.strftime("%Y-%m-%d", time.localtime(path.stat().st_mtime)),
                      "time": path.stat().st_mtime})
    found.sort(key=lambda t: -t.pop("time"))
    return found


def connect(folder):
    return sqlite3.connect(f"file:{folder / 'sqlite.db'}?mode=ro", uri=True)


def one_date(day, month, year):
    return " ".join(str(part) for part in (day or None, MONTHS[month] if month else None, year or None) if part)


def date_text(date):
    """A Gramps date as it reads on a chart: 3 Mar 1923, abt. 1850, 1850-1855, or its own text."""
    if not date:
        return ""
    value, modifier = date.get("dateval") or [0, 0, 0, False], date.get("modifier", 0)
    if modifier == TEXT_ONLY:
        return date.get("text", "")
    text = one_date(*value[:3])
    if not text:
        return date.get("text", "")
    if modifier in (RANGE, SPAN) and len(value) >= 7:
        text += "–" + one_date(*value[4:7])
    prefix = {BEFORE: "bef. ", AFTER: "aft. ", ABOUT: "abt. ", FROM: "from ", TO: "to "}.get(modifier, "")
    prefix = {1: "est. ", 2: "calc. "}.get(date.get("quality", 0), "") + prefix
    return prefix + text


def date_order(date):
    """A Gramps date as a number to put dates in order (19230303 for 3 Mar 1923), 0 if unknown."""
    day, month, year = ((date or {}).get("dateval") or [0, 0, 0])[:3]
    return year * 10000 + month * 100 + day if year else 0


def life_event(refs, index, events, wanted):
    """The birth (or death) for a box: the one Gramps marks, else a baptism or burial instead."""
    chosen = [events.get(r["ref"]) for r in refs]
    if 0 <= index < len(chosen) and chosen[index]:
        kinds = dict(STAND_INS[wanted])
        event = chosen[index]
        if event["type"] in kinds and date_text(event["date"]):
            return {"kind": kinds[event["type"]], "date": date_text(event["date"]), "order": date_order(event["date"])}
    for kind, label in STAND_INS[wanted]:
        for event in chosen:
            if event and event["type"] == kind and date_text(event["date"]):
                return {"kind": label, "date": date_text(event["date"]), "order": date_order(event["date"])}
    return None


def name_parts(name):
    """The forenames, and the surnames with any suffix."""
    first = name.get("first_name", "").strip()
    surnames = " ".join(s["surname"].strip() for s in name.get("surname_list", []) if s.get("surname", "").strip())
    return first, " ".join(part for part in (surnames, name.get("suffix", "").strip()) if part)


def full_name(name):
    return " ".join(part for part in name_parts(name) if part) or "(no name)"


class PlainData(pickle.Unpickler):
    """Gramps 5's records are pickled lists, tuples, strings and numbers: anything else is refused."""

    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"not plain data: {module}.{name}")


def gramps5(table, r):
    """A Gramps 5 record (as Gramps 5's serialize() made it) in the shape of Gramps 6's JSON,
    as far as the chart needs it."""
    ref = lambda refs: [{"ref": x[3]} for x in refs]       # event and child references
    if table == "person":
        name = r[3]
        return {"handle": r[0], "gramps_id": r[1], "gender": r[2],
                "primary_name": {"first_name": name[4], "suffix": name[6],
                                 "surname_list": [{"surname": s[0]} for s in name[5]]},
                "death_ref_index": r[5], "birth_ref_index": r[6], "event_ref_list": ref(r[7]),
                "family_list": r[8], "parent_family_list": r[9]}
    if table == "family":
        return {"handle": r[0], "father_handle": r[2], "mother_handle": r[3],
                "child_ref_list": ref(r[4]), "event_ref_list": ref(r[6])}
    date = r[3]
    return {"handle": r[0], "type": {"value": r[2][0]},
            "date": date and {"modifier": date[1], "quality": date[2], "dateval": date[3], "text": date[4]}}


def records(db, table):
    """Each person, family or event of a tree, as Gramps 6's JSON (or as near as gramps5 makes it)."""
    columns = {row[1] for row in db.execute(f"pragma table_info({table})")}
    if "json_data" in columns:
        for (data,) in db.execute(f"select json_data from {table}"):
            yield json.loads(data)
    else:
        for (data,) in db.execute(f"select blob_data from {table}"):
            yield gramps5(table, PlainData(io.BytesIO(data)).load())


def tree(folder):
    with connect(folder) as db:
        events = {}
        for e in records(db, "event"):
            events[e["handle"]] = {"type": e["type"]["value"], "date": e.get("date")}
        people = {}
        for p in records(db, "person"):
            refs = p.get("event_ref_list", [])
            people[p["handle"]] = {
                "id": p["gramps_id"], "name": full_name(p["primary_name"]),
                "given": name_parts(p["primary_name"])[0], "surname": name_parts(p["primary_name"])[1],
                "gender": {0: "F", 1: "M"}.get(p.get("gender"), "U"),
                "born": life_event(refs, p.get("birth_ref_index", -1), events, BIRTH),
                "died": life_event(refs, p.get("death_ref_index", -1), events, DEATH),
                "families": p.get("family_list", []), "parents": p.get("parent_family_list", []),
            }
        families = {}
        for f in records(db, "family"):
            married = next((events[r["ref"]]["date"] for r in f.get("event_ref_list", [])
                            if r["ref"] in events and events[r["ref"]]["type"] == MARRIAGE
                            and date_text(events[r["ref"]]["date"])), None)
            families[f["handle"]] = {
                "father": f.get("father_handle"), "mother": f.get("mother_handle"),
                "children": [c["ref"] for c in f.get("child_ref_list", []) if c["ref"] in people],
                "married": {"kind": "m.", "date": date_text(married), "order": date_order(married)} if married else None,
            }
    return {"name": (folder / "name.txt").read_text().strip(), "kind": "Gramps", "people": people, "families": families}


# GEDCOM files (any family tree program's export, read without it): each person's name, gender,
# birth and death, and each family's husband, wife, children and marriage; the rest is passed over
GED_LINE = re.compile(r"\s*(\d+)\s+(?:@([^@]+)@\s+)?(\S+)(?: (.*))?")
GED_STAND_INS = {"born": [("BIRT", "b."), ("BAPM", "bap."), ("CHR", "chr.")],
                 "died": [("DEAT", "d."), ("BURI", "bur.")]}
GED_WORDS = {"ABT": "ABT", "ABOUT": "ABT", "CIRCA": "ABT", "CA": "ABT", "C": "ABT", "BEF": "BEF",
             "BEFORE": "BEF", "AFT": "AFT", "AFTER": "AFT", "EST": "EST", "ESTIMATED": "EST",
             "CAL": "CAL", "CALCULATED": "CAL", "BET": "BET", "BETWEEN": "BET", "FROM": "FROM",
             "TO": "TO", "INT": "INT"}
GED_PREFIX = {"ABT": "abt. ", "BEF": "bef. ", "AFT": "aft. ", "EST": "est. ", "CAL": "calc. ", "FROM": "from "}

# ANSEL (GEDCOM 5.5's own character set): its letters, and its accents, which come before their letter
ANSEL = {b: c for b, c in zip(range(0xA1, 0xC9), "ŁØĐÞÆŒʹ·♭®±ƠƯʼ\0ʻłøđþæœʺı£ð\0ơư\0\0°ℓ℗©♯¿¡ß€") if c != "\0"}
ANSEL[0xCF] = "ß"
ANSEL_ACCENTS = {b: c for b, c in zip(range(0xE0, 0xFF), "\u0309\u0300\u0301\u0302\u0303\u0304\u0306\u0307\u0308"
                         "\u030c\u030a\ufe20\ufe21\u0315\u030b\u0310\u0327\u0328\u0323\u0324\u0325"
                         "\u0333\u0332\u0326\u031c\u032e\ufe22\ufe23\0\0\u0313") if c != "\0"}
MONTH_NAMES = [""] + [m.upper() for m in ("January February March April May June July August "
                                           "September October November December").split()]
gedcom_cache = {}                # what each file gave, by path, with its time and size when read


def ansel(raw):
    """ANSEL bytes as text: each accent moved after its letter, and put together where Unicode can."""
    out, accents = [], ""
    for b in raw:
        if b in ANSEL_ACCENTS:
            accents += ANSEL_ACCENTS[b]
        else:
            out.append((chr(b) if b < 0x80 else ANSEL.get(b, "�")) + accents)
            accents = ""
    return unicodedata.normalize("NFC", "".join(out) + accents)


def gedcom_text(raw):
    """A GEDCOM file's text, in the character set its header names (or a byte-order mark shows)."""
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return raw.decode("utf-16")
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw[3:].decode("utf-8", errors="replace")
    char = re.search(rb"\n\s*1\s+CHAR\s+(\S+)", raw[:2000])
    char = char[1].decode("ascii", "replace").upper() if char else ""
    try:
        return raw.decode("utf-8")                     # what most files are, whatever they say
    except UnicodeDecodeError:
        return ansel(raw) if char == "ANSEL" else raw.decode("cp1252", errors="replace")


def ged_day(text):
    """One GEDCOM date (3 MAR 1923, Mar 1923, 1923, 3 March 1923, 1700/01) as (day, month, year),
    or None if it isn't one."""
    words = re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", text.replace(",", " "), flags=re.I).split()
    if len(words) == 3 and words[1].isdigit() and not words[0].isdigit():     # Aug 30 1842
        words[:2] = words[1::-1]
    if not words or not re.fullmatch(r"\d{1,4}(/\d{1,2})?", words[-1]):
        return None
    year, rest = int(words[-1].split("/")[0]), words[:-1]
    month = day = 0
    if rest:
        word = rest[-1].upper().rstrip(".")
        month = next((i for i, m in enumerate(MONTH_NAMES) if i and len(word) >= 3 and m.startswith(word)), 0)
        if not month:
            return None
        rest = rest[:-1]
    if rest:
        if len(rest) > 1 or not rest[0].isdigit() or not 1 <= int(rest[0]) <= 31:
            return None
        day = int(rest[0])
    return day, month, year


def ged_date(value):
    """A GEDCOM date as the chart has it ({"date": text, "order"}), its own text if it can't be read."""
    value = re.sub(r"@#D[^@]*@", "", value or "")                         # GEDCOM 5.5's calendars,
    value = re.sub(r"\b(GREGORIAN|JULIAN|FRENCH_R|HEBREW)\b", "", value).strip()  # and GEDCOM 7's
    text = re.sub(r"\s*\(.*\)\s*", " ", value).strip()        # INT 1850 (about then): the date
    if not text:
        return {"date": value.strip("()"), "order": 0} if value else None
    first, *rest = text.split()
    word = GED_WORDS.get(first.upper().rstrip("."))
    parts = [" ".join(rest)] if word else [text]
    if word in ("BET", "FROM"):
        parts = re.split(r"\s+(?:AND|TO|-)\s+", parts[0], maxsplit=1, flags=re.I)
    days = [ged_day(p) for p in parts]
    if not all(days):
        return {"date": value, "order": 0}
    shown = "–".join(one_date(*d) for d in days)
    if len(days) == 1:
        shown = {"TO": "to "}.get(word, GED_PREFIX.get(word, "")) + shown
    day, month, year = days[0]
    return {"date": shown, "order": year * 10000 + month * 100 + day}


def gedcom_records(text):
    """Each record at level 0 that matters (people and families), as its id, kind and lines below it:
    (level, tag, value), only what the chart could use kept."""
    records, current = [], None
    for line in text.splitlines():
        m = GED_LINE.match(line)
        if not m:
            continue
        level, xref, tag, value = int(m[1]), m[2], m[3].upper(), (m[4] or "").strip()
        if level == 0:
            current = (xref, tag, []) if xref and tag in ("INDI", "FAM") else None
            if current:
                records.append(current)
        elif current and level <= 2:
            current[2].append((level, tag, value))
    return records


def gedcom_tree(path):
    """A GEDCOM file read as tree() reads a Gramps tree: people by id (their @I12@ without the @s)."""
    people, families = {}, {}
    for xref, kind, lines in gedcom_records(gedcom_text(path.read_bytes())):
        events, top = [], None
        for level, tag, value in lines:              # each event at level 1 with its date below it
            if level == 1:
                top = tag
                events.append([tag, value, None])
            elif tag == "DATE" and top and events:
                events[-1][2] = events[-1][2] or ged_date(value)
        links = lambda t: [v.strip("@") for t2, v, _ in events if t2 == t and v.startswith("@")]
        if kind == "INDI":
            name = next((v for t, v, _ in events if t == "NAME"), "")
            given, surname, suffix = (name.split("/") + ["", ""])[:3] if "/" in name else (name, "", "")
            p = {"id": xref, "given": " ".join(given.split()), "surname": " ".join(f"{surname} {suffix}".split()),
                 "gender": {"M": "M", "F": "F"}.get(next((v[:1].upper() for t, v, _ in events if t == "SEX"), ""), "U"),
                 "families": links("FAMS"), "parents": links("FAMC")}
            for field, kinds in GED_STAND_INS.items():
                p[field] = next(({"kind": label, **date} for k, label in kinds for t, _, date in events
                                 if t == k and date and date["date"]), None)
            p["name"] = " ".join(part for part in (p["given"], p["surname"]) if part) or "(no name)"
            people[xref] = p
        else:
            married = next((d for t, _, d in events if t == "MARR" and d and d["date"]), None)
            families[xref] = {"father": next(iter(links("HUSB")), None), "mother": next(iter(links("WIFE")), None),
                              "children": links("CHIL"), "married": {"kind": "m.", **married} if married else None}
    for fh, f in families.items():               # each link as the family has it, if the person lacks it
        for h, field in [(f["father"], "families"), (f["mother"], "families")] + [(c, "parents") for c in f["children"]]:
            if h in people and fh not in people[h][field]:
                people[h][field].append(fh)
        f["father"], f["mother"] = (h if h in people else None for h in (f["father"], f["mother"]))
        f["children"] = [c for c in f["children"] if c in people]
    return {"name": path.name, "kind": "GEDCOM", "people": people, "families": families}


def gedcom_file(path):
    """gedcom_tree(path), kept until the file changes."""
    stat = path.stat()
    kept = gedcom_cache.get(path)
    if not kept or kept[0] != (stat.st_mtime, stat.st_size):
        kept = gedcom_cache[path] = ((stat.st_mtime, stat.st_size), gedcom_tree(path))
    return kept[1]


def saved_charts():
    try:
        return json.loads(CHARTS.read_text())
    except (FileNotFoundError, ValueError):
        return []


def keep_charts(charts):
    if CHARTS.exists():
        BACKUPS.mkdir(exist_ok=True)
        today = BACKUPS / f"charts-{time.strftime('%Y-%m-%d')}.json"
        if not today.exists():
            today.write_bytes(CHARTS.read_bytes())
            for old in sorted(BACKUPS.glob("charts-*.json"))[:-60]:
                old.unlink()
    charts.sort(key=lambda c: c["name"].lower())
    new = CHARTS.with_suffix(".new")
    new.write_text(json.dumps(charts, indent=1, ensure_ascii=False))
    new.replace(CHARTS)


# How a chart is presented (as tree.js's LOOK): its title (empty: "The family of" the key person) and
# commentary, in Markdown, each at a size and on the left or centred, and whether the source shows
LOOK = {"title": "", "titleSize": "normal", "titleAlign": "left", "text": "", "textSize": "normal",
        "textAlign": "left", "source": True}


# The colours a box can be picked out in (as tree.js's HIGHLIGHTS), or "none" for the key person's
MARKS = {"green", "blue", "red", "gold", "purple", "grey", "none"}


def look_of(look):
    """A chart's presentation as the page sends it: just what's known, the rest as at first."""
    look = look if isinstance(look, dict) else {}
    out = dict(LOOK)
    for k, v in LOOK.items():
        given = look.get(k)
        if type(given) is not type(v):
            continue
        if k.endswith("Size") and given not in ("small", "normal", "large"):
            continue
        if k.endswith("Align") and given not in ("left", "centre"):
            continue
        out[k] = given[:300 if k == "title" else 10000] if isinstance(given, str) else given
    return out


def save_chart(chart):
    """A chart as the page sends it: its name, Gramps tree, first person and what's shown."""
    name = str(chart.get("name", "")).strip()[:100]
    if not name or not chart.get("tree") or not chart.get("root"):
        return None
    chart = {"name": name, "tree": str(chart["tree"]), "root": str(chart["root"]),
             "start": str(chart.get("start") or chart["root"]),
             "excluded": [str(h) for h in chart.get("excluded", [])],
             "open": [str(h) for h in chart.get("open", [])],
             "single": [str(h) for h in chart.get("single", [])],
             "ups": [str(h) for h in chart.get("ups", [])],
             "swapped": [str(h) for h in chart.get("swapped", [])],
             "moves": {str(h): round(float(dx), 1) for h, dx in (chart.get("moves") or {}).items()
                       if isinstance(dx, (int, float)) and dx},
             "marks": {str(h): m for h, m in (chart.get("marks") or {}).items() if m in MARKS},
             "look": look_of(chart.get("look")),
             "saved": time.strftime("%Y-%m-%d %H:%M")}
    with charts_lock:
        charts = [c for c in saved_charts() if c["name"] != name] + [chart]
        keep_charts(charts)
    return chart


def about():
    """What About lists: this copy's version, where its trees and charts are, and what runs it."""
    released = time.strptime(RELEASED, "%Y-%m-%d")
    backups = sorted(BACKUPS.glob("charts-*.json"))
    folders, how = gramps_folders()
    return [
        ["Version", VERSION],
        ["Released", f"{released.tm_mday} {time.strftime('%B %Y', released)}"],
        ["Gramps trees", f"{sum(1 for t in trees() if t['people'] and not t['id'].startswith('ged:'))}, in "
                         f"{', '.join(map(str, folders)) or 'no folder'} ({how})"],
        ["GEDCOM files", f"{sum(1 for t in trees() if t['id'].startswith('ged:'))}, in {gedcom_folder()}"],
        ["Your files", str(FILES_DIR)],
        ["Settings", ("in " if settings() else "couldn't be read, so not used: ") + SETTINGS.name if SETTINGS.exists()
                     else f"none: the folders are found (a {SETTINGS.name} there can set them)"],
        ["Saved charts", f"{len(saved_charts())}, in {CHARTS.name}"],
        ["Chart copies", f"{len(backups)}, the latest {backups[-1].stem[7:]}, in {BACKUPS.name}" if backups
                         else f"none yet: one is kept in {BACKUPS.name} each day the charts change"],
        ["Pictures", f"{sum(1 for _ in PICTURES.glob('*.png'))}, in {PICTURES.name}"],
        ["Program", str(HERE)],
        ["Python", platform.python_version()],
        ["System", f"{platform.system()} {platform.release()} ({platform.machine()})"],
    ]


def save_picture(name, png):
    """A chart's picture, named after the chart; the file's path, or None if it isn't a PNG."""
    if not png.startswith(b"\x89PNG"):
        return None
    name = re.sub(r'[/\\:*?"<>|\x00-\x1f]', "", name).strip(" .")[:120] or "MyFamilyTree"
    PICTURES.mkdir(parents=True, exist_ok=True)
    path = PICTURES / f"{name}.png"
    path.write_bytes(png)
    return path


class Handler(BaseHTTPRequestHandler):

    def send(self, status, body, kind="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path in FILES:
            file, kind = FILES[url.path]
            self.send(200, file.read_bytes(), kind)
        elif url.path == "/api/trees":
            self.send(200, trees())
        elif url.path == "/api/tree":
            wanted = parse_qs(url.query).get("id", [""])[0]
            known = any(t["id"] == wanted for t in trees())
            try:
                found = None if not known else gedcom_file(gedcom_folder() / wanted[4:]) if wanted.startswith("ged:") \
                    else tree(gramps_trees()[wanted])
            except (OSError, sqlite3.Error, pickle.UnpicklingError, LookupError, TypeError, ValueError) as error:
                return self.send(500, {"error": f"it couldn't be read ({error})"})
            if found:
                self.send(200, found)
            else:
                self.send(404, {"error": "no such family tree"})
        elif url.path == "/api/charts":
            self.send(200, saved_charts())
        elif url.path == "/api/about":
            self.send(200, about())
        else:
            self.send(404, {"error": "not found"})

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path == "/api/picture":
            size = int(self.headers.get("Content-Length", 0))
            if size > 64_000_000:
                return self.send(413, {"error": "too big"})
            path = save_picture(parse_qs(url.query).get("name", [""])[0], self.rfile.read(size))
            return self.send(200, {"path": str(path)}) if path else self.send(400, {"error": "not a PNG"})
        if url.path == "/api/stop" and self.headers.get("X-MyFamilyTree"):
            self.send(200, {"stopping": True})
            return threading.Thread(target=self.server.shutdown).start()
        if url.path != "/api/charts":
            return self.send(404, {"error": "not found"})
        try:
            chart = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        except ValueError:
            chart = None
        chart = save_chart(chart) if isinstance(chart, dict) else None
        self.send(200, chart) if chart else self.send(400, {"error": "a chart needs a name"})

    def do_DELETE(self):
        url = urlsplit(self.path)
        if url.path != "/api/charts":
            return self.send(404, {"error": "not found"})
        name = parse_qs(url.query).get("name", [""])[0]
        with charts_lock:
            charts = saved_charts()
            if not any(c["name"] == name for c in charts):
                return self.send(404, {"error": "no such chart"})
            keep_charts([c for c in charts if c["name"] != name])
        self.send(200, {"deleted": name})

    def log_message(self, format, *args):
        pass


def open_page():
    webbrowser.open(f"http://localhost:{PORT}")


def running_already():
    """Whether it's this that has the port, started before (About answers as this would)."""
    try:
        with urlopen(f"http://127.0.0.1:{PORT}/api/about", timeout=3) as r:
            return json.load(r)[0][0] == "Version"
    except (OSError, ValueError, LookupError, TypeError):
        return False


MENU_MARK = "Made by MyFamilyTree-Browser's tree.py"


def add_to_menu():
    """An entry in the computer's menu of programs that starts this (and so opens the page) with no
    terminal: Linux's applications menu, the Start menu on Windows, or an app in ~/Applications on
    a Mac. Made the first time, and again if this folder has moved (as when a new copy is
    downloaded) or Python has (a new version), but not if it's taken away: menu.txt keeps the
    folder and Python's folder it was made for. An entry of that name made some other way is left
    alone."""
    made_for = f"{HERE}\n{Path(sys.executable).parent}"
    if MENU.exists() and MENU.read_text(encoding="utf-8").strip() == made_for:
        return
    FILES_DIR.mkdir(parents=True, exist_ok=True)
    python, script = Path(sys.executable), HERE / "tree.py"
    if sys.platform == "win32":
        pythonw = python.with_name("pythonw.exe")                    # pythonw: no console window
        link = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/MyFamilyTree.lnk"
        quote = lambda s: "'" + str(s).replace("'", "''") + "'"
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command",
                        f"$s = (New-Object -ComObject WScript.Shell).CreateShortcut({quote(link)}); "
                        f"$s.TargetPath = {quote(pythonw if pythonw.exists() else python)}; "
                        f"$s.Arguments = {quote(chr(34) + str(script) + chr(34))}; "
                        f"$s.WorkingDirectory = {quote(HERE)}; $s.IconLocation = {quote(HERE / 'myfamilytree.ico')}; "
                        f"$s.Description = 'Charts of your family, from Gramps or a GEDCOM file'; $s.Save()"],
                       check=True, capture_output=True, timeout=60, creationflags=0x08000000)   # no window
    elif sys.platform == "darwin":
        app = Path.home() / "Applications/MyFamilyTree.app"
        run = app / "Contents/MacOS/MyFamilyTree"
        if app.exists() and not (run.is_file() and MENU_MARK in run.read_text(encoding="utf-8", errors="replace")):
            return MENU.write_text(made_for, encoding="utf-8")
        (app / "Contents/Resources").mkdir(parents=True, exist_ok=True)
        run.parent.mkdir(exist_ok=True)
        (app / "Contents/Info.plist").write_text(
            '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" '
            '"http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n'
            '<key>CFBundleName</key><string>MyFamilyTree</string>\n'
            '<key>CFBundleIdentifier</key><string>io.github.paulagolder.myfamilytree</string>\n'
            '<key>CFBundleExecutable</key><string>MyFamilyTree</string>\n'
            '<key>CFBundleIconFile</key><string>myfamilytree.icns</string>\n'
            '<key>CFBundlePackageType</key><string>APPL</string>\n</dict></plist>\n', encoding="utf-8")
        (app / "Contents/Resources/myfamilytree.icns").write_bytes((HERE / "myfamilytree.icns").read_bytes())
        sh = lambda s: "'" + str(s).replace("'", "'\\''") + "'"
        run.write_text(f"#!/bin/sh\n# {MENU_MARK}: starts it, and so opens the page\n"     # this Python, or another
                       f"for p in {sh(python)} /usr/local/bin/python3 /opt/homebrew/bin/python3 /usr/bin/python3; do\n"
                       f'  [ -x "$p" ] && {{ nohup "$p" {sh(script)} >/dev/null 2>&1 & exit 0; }}\n'
                       f"done\n", encoding="utf-8")
        run.chmod(0o755)
    else:
        entry = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "applications/myfamilytree.desktop"
        if entry.exists() and (entry.is_symlink() or MENU_MARK not in entry.read_text(encoding="utf-8", errors="replace")):
            return MENU.write_text(made_for, encoding="utf-8")
        entry.parent.mkdir(parents=True, exist_ok=True)
        # an Exec argument: quoted, with " ` $ and backslash escaped, then each backslash doubled again
        # (the spec's two rules), and % doubled
        desk = lambda s: '"' + re.sub(r'(["`$\\])', r"\\\1", str(s)).replace("\\", "\\\\").replace("%", "%%") + '"'
        entry.write_text(f"[Desktop Entry]\n# {MENU_MARK}\nType=Application\nName=MyFamilyTree\n"
                         f"GenericName=Family tree charts\nComment=Charts of your family, from Gramps or a GEDCOM file\n"
                         f"Exec={desk(python)} {desk(script)}\nIcon={HERE / 'myfamilytree.svg'}\nTerminal=false\n"
                         f"Categories=Office;\n", encoding="utf-8")
    MENU.write_text(made_for, encoding="utf-8")


if __name__ == "__main__":
    gedcom_folder().mkdir(parents=True, exist_ok=True)
    if (HERE / "charts.json").exists() and not CHARTS.exists():    # where charts were kept at first
        (HERE / "charts.json").rename(CHARTS)
    browser = "--no-browser" not in sys.argv
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:                       # the port taken: most likely by this, started before
        if not running_already():
            print(f"Something else is using port {PORT}, so MyFamilyTree-Browser can't start.")
            raise SystemExit(1)
        print(f"MyFamilyTree-Browser is running already, at http://localhost:{PORT}")
        if browser:
            open_page()
        raise SystemExit(0)
    try:
        add_to_menu()
    except (OSError, subprocess.SubprocessError) as error:      # no matter: it can be started as before
        print(f"It couldn't be added to the menu of programs ({error})")
    print(f"MyFamilyTree-Browser is at http://localhost:{PORT} (Ctrl+C here, or Info ▸ Stop on the page, stops it)")
    if browser:
        threading.Thread(target=open_page, daemon=True).start()
    try:
        server.serve_forever()                # until Ctrl+C, or Info ▸ Stop on the page
    except KeyboardInterrupt:
        pass
    print("Stopped.")
