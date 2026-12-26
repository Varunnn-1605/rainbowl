"""The nightly job: add yesterday's weather, judge it, and price the next month when a month ends.

Rules it keeps:
- A day is added only when all six cities are complete. Days are added in order, with no gaps.
- A day or a price that has been written is never changed.
- Running it twice changes nothing. Missing a night is fine: the next run catches up.
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import os
import sys
from pathlib import Path
import pandas as pd
import model
from feed import Feed, NotReady, POINTS

CREDIT = "Weather data by Open-Meteo.com (CC BY 4.0), from ECMWF IFS. El Nino index: NOAA CPC."
ONI_URL = "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt"
FIELDS = ["date", "city", "rain_mm", "tmax_c", "hot_from_c", "verdict", "judged_at", "seal"]


def judge(rain, tmax, hot_from):
    return "S" if rain >= model.STORM_MM else "R" if rain >= model.RAIN_MM else "H" if tmax >= hot_from else "-"


def seal(previous, row):
    """Each line's seal depends on the line before it, so an old line can't be edited without breaking the rest."""
    return hashlib.sha256((previous + "|" + "|".join(str(row[k]) for k in FIELDS[:-1])).encode()).hexdigest()[:20]


def check_seals(rows):
    last = ""
    for r in rows:
        if r["seal"] != seal(last, r): raise ValueError(f"the log was changed at {r['date']} {r['city']}")
        last = r["seal"]
    return last


def write(path, text):
    """Write beside the file, then swap, so a crash can't leave half a file."""
    tmp = Path(str(path) + ".tmp"); tmp.write_text(text); os.replace(tmp, path)


class Store:
    def __init__(s, site, state):
        s.site, s.state = Path(site), Path(state)
        s.days, s.prices = (json.loads((s.site / f"{n}.json").read_text()) for n in ("days", "prices"))
        s.weather = pd.read_csv(s.state / "weather.csv", parse_dates=["date"])
        s.log_path = s.state / "log.csv"; s.log = list(csv.DictReader(s.log_path.open())) if s.log_path.exists() else []
        s.last = check_seals(s.log)
        ends = {c: dt.date.fromisoformat(d["start"]) + dt.timedelta(len(d["verdict"]) - 1) for c, d in s.days["days"].items()}
        if len(set(ends.values())) != 1 or set(ends) != set(POINTS): raise ValueError(f"cities end on different days: {ends}")
        s.data_to = next(iter(ends.values()))
        if s.weather.date.max().date() != s.data_to: raise ValueError("weather.csv and days.json end on different days")

    def add_day(s, date, readings, now):
        month = f"{date:%Y-%m}"; rows = []
        for city in sorted(readings):
            rain, tmax = readings[city]; hot = s.prices["prices"][city][month]["hot_c"]; v = judge(rain, tmax, hot); d = s.days["days"][city]
            d["rain_mm"].append(rain); d["tmax_c"].append(tmax); d["verdict"] += v
            row = dict(date=str(date), city=city, rain_mm=rain, tmax_c=tmax, hot_from_c=hot, verdict=v, judged_at=now); row["seal"] = s.last = seal(s.last, row); s.log.append(row)
            rows.append({"city": city, "date": pd.Timestamp(date), "rain_mm": rain, "tmax_c": tmax})
        s.weather = pd.concat([s.weather, pd.DataFrame(rows)], ignore_index=True); s.data_to = date

    def add_prices(s, month, cards):
        for city, c in cards.items():
            if month in s.prices["prices"][city]: raise ValueError(f"{month} already has a price")
            s.prices["prices"][city][month] = c

    def save(s):
        for obj, name in ((s.days, "days"), (s.prices, "prices")):
            obj["credit"], obj["data_to"] = CREDIT, str(s.data_to); write(s.site / f"{name}.json", json.dumps(obj, separators=(",", ":")))
        w = s.weather.sort_values(["city", "date"]); write(s.state / "weather.csv", w.assign(date=w.date.dt.strftime("%Y-%m-%d")).to_csv(index=False, lineterminator="\n"))
        with open(str(s.log_path) + ".tmp", "w", newline="") as f: out = csv.DictWriter(f, FIELDS, lineterminator="\n"); out.writeheader(); out.writerows(s.log)
        os.replace(str(s.log_path) + ".tmp", s.log_path)
        write(s.site / "latest.json", json.dumps(s.latest(), separators=(",", ":")))

    def latest(s, days=45):
        """A small file for the pledge service: the last sealed days as text, and the prices for those months and the next."""
        since = str(s.data_to - dt.timedelta(days - 1)); log = [[str(r[k]) for k in FIELDS] for r in s.log if r["date"] >= since]
        months = sorted({r[0][:7] for r in log} | {f"{s.data_to + dt.timedelta(1):%Y-%m}"})
        prices = {m: {c: {"hot_c": p[m]["hot_c"], **p[m]["both"]} for c, p in s.prices["prices"].items() if m in p} for m in months}
        return {"credit": CREDIT, "data_to": str(s.data_to), "prices": {m: c for m, c in prices.items() if c}, "log": log}


def run(store, feed, get_oni, now, say=print, max_days=60):
    """Returns the number of days added, the number of months priced, and any problem a person should look at.
    What was finished before the problem is still worth saving."""
    ready = feed.last_complete_day(); added = priced = 0; problem = None
    # The feed may only move forward through time, and never past yesterday in Malaysia.
    ready = min(ready, (now + dt.timedelta(hours=8)).date() - dt.timedelta(1))
    while True:
        nxt = store.data_to + dt.timedelta(1); month = f"{nxt:%Y-%m}"
        if nxt.day == 1 and month not in next(iter(store.prices["prices"].values())):
            try: cards = model.price_month(store.weather, get_oni(), month)
            except Exception as e: problem = f"no price for {month}, so its days can't be judged: {e}"; break
            store.add_prices(month, cards); priced += 1
            say(f"priced {month}: " + ", ".join(f"{c} {v['both']['p10']}-{v['both']['p90']} days" for c, v in cards.items()))
        if nxt > ready or added >= max_days: break
        try: readings = {c: feed.day(c, nxt) for c in POINTS}
        except NotReady as e: say(f"waiting: {e}"); break
        except Exception as e: problem = f"{nxt} not added: {e}"; break      # a bad reading, or the feed is down
        store.add_day(nxt, readings, now.strftime("%Y-%m-%dT%H:%MZ")); added += 1
        say(f"{nxt}: " + ", ".join(f"{c} {store.days['days'][c]['verdict'][-1]} ({r:.1f} mm, {t:.1f} C)" for c, (r, t) in readings.items()))
    say(f"added {added} day(s) and {priced} price(s). Weather is complete to {store.data_to}."); return added, priced, problem


def main():
    a = argparse.ArgumentParser(); a.add_argument("--site", default="data"); a.add_argument("--state", default="job/state"); a.add_argument("--dry-run", action="store_true"); a = a.parse_args()
    store = Store(a.site, a.state); now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    oni = lambda: model.read_oni(pd.read_csv(ONI_URL, sep=r"\s+"))
    added, priced, problem = run(store, Feed(), oni, now)
    if (added or priced) and not a.dry_run: store.save()
    if problem: print(f"::error::{problem}"); return 1
    late = (now + dt.timedelta(hours=8)).date() - store.data_to
    if late.days > 4: print(f"::error::the weather is {late.days} days behind"); return 1
    return 0


if __name__ == "__main__": sys.exit(main())
