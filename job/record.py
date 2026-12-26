"""Keep an outside copy of the pledge record's daily seals.

The pledge service seals each day of its record. This copies the new seals into this repository, where everyone
can see when they were written. If the service ever changed an old day, its seal would stop matching the copy.
"""
import csv
import json
import sys
import urllib.request
from pathlib import Path

FIELDS = ["date", "lines", "seal"]


def ask(url, method="GET"):
    r = urllib.request.Request(url, method=method, headers={"user-agent": "rainbowl-nightly"}, data=b"" if method == "POST" else None)
    with urllib.request.urlopen(r, timeout=60) as f: return json.load(f)


def copy_seals(api, path, ask=ask):
    """Add new seals to the copy. Returns how many were added, and stops if an old one no longer matches."""
    kept = list(csv.DictReader(path.open())) if path.exists() else []; before = kept[-2]["date"] if len(kept) > 1 else ""; new = []
    while True:
        page = ask(f"{api}/v1/seals?after={new[-1]['date'] if new else before}")
        if not page: break
        new += page
    known = {k["date"]: k["seal"] for k in kept}
    for n in new:
        if known.get(n["date"], n["seal"]) != n["seal"]: raise ValueError(f"the service's record of {n['date']} is not the one it had before")
    if kept and kept[-1]["date"] not in {n["date"] for n in new}: raise ValueError(f"the service has lost {kept[-1]['date']}")
    add = [n for n in new if n["date"] not in known]
    if add:
        with path.open("a", newline="") as f:
            out = csv.DictWriter(f, FIELDS, lineterminator="\n")
            if not kept: out.writeheader()
            out.writerows({k: n[k] for k in FIELDS} for n in add)
    return len(add)


def main():
    api = json.loads(Path("service.json").read_text())["api"]
    if not api: print("The pledge service isn't online yet, so there is nothing to copy."); return 0
    try: print(ask(f"{api}/v1/run", "POST")); n = copy_seals(api, Path("data/record.csv"))
    except Exception as e: print(f"::error::{e}"); return 1
    print(f"copied {n} new seal(s)"); return 0


if __name__ == "__main__": sys.exit(main())
