"""Reads the weather: ECMWF IFS at 9 km, from Open-Meteo's open database on AWS (CC BY 4.0).

Each file covers 504 hours (21 days) for every point of the grid. Only the few kilobytes that hold
our six points are downloaded.
"""
import datetime as dt
import requests
from requests.adapters import HTTPAdapter
from urllib3.util import Retry

BUCKET = "https://openmeteo.s3.amazonaws.com/data/ecmwf_ifs"
HOURS_PER_FILE = 504
LAPSE = 0.0065          # degrees C per metre of height
KL = dt.timedelta(hours=8)
EPOCH = dt.datetime(1970, 1, 1)

# city: (grid point, height of the grid point in m, height of the city in m). Same points the model was trained on.
POINTS = {
    "George Town": (2912589, 101, 6), "Johor Bahru": (3189228, 29, 46), "Kota Bharu": (2864544, 7, 9),
    "Kota Kinabalu": (2879108, 2, 7), "Kuala Lumpur": (3074081, 17, 55), "Kuching": (3184271, 33, 5),
}


class NotReady(Exception):
    """The day's weather isn't complete yet. Nothing is wrong: try again later."""


class BadReading(Exception):
    """The feed returned something that can't be real weather."""


class Web:
    """Fetches parts of files over https, in the shape the .om reader asks for."""
    def __init__(self):
        self.http = requests.Session(); self.bytes = 0
        self.http.mount("http", HTTPAdapter(max_retries=Retry(5, backoff_factor=2, status_forcelist=(429, 500, 502, 503, 504))))

    def size(self, path):
        r = self.http.head(path, timeout=60); r.raise_for_status(); return int(r.headers["Content-Length"])

    def cat_file(self, path, start=None, end=None, **_):
        if start is None: start = 0
        if end is None: end = self.size(path)
        r = self.http.get(path, headers={"Range": f"bytes={start}-{end - 1}"}, timeout=120); r.raise_for_status()
        if r.status_code != 206 or len(r.content) != end - start: raise IOError(f"{path}: asked for {end - start} bytes, got {len(r.content)}")
        self.bytes += len(r.content); return r.content


class Feed:
    def __init__(self, base=BUCKET):
        self.base, self.web, self.files = base, Web(), {}

    def last_complete_day(self):
        """A day in Malaysia ends at 16:00 UTC. The run that starts at 12:00 UTC is the one that completes it."""
        r = self.web.http.get(f"{self.base}/static/meta.json", timeout=60); r.raise_for_status(); meta = r.json()
        if meta["chunk_time_length"] != HOURS_PER_FILE or meta["temporal_resolution_seconds"] != 3600:
            raise BadReading("the feed has changed its file layout")
        run = EPOCH + dt.timedelta(seconds=meta["last_run_initialisation_time"])
        return (run - dt.timedelta(hours=12)).date()

    def _hours(self, variable, point, first, count):
        from omfiles import OmFileReader
        out, h = [], first
        while h < first + count:
            chunk, at = divmod(h, HOURS_PER_FILE)
            stop = min(HOURS_PER_FILE, at + first + count - h)
            key = f"{variable}/chunk_{chunk}.om"
            if key not in self.files:
                self.files[key] = OmFileReader.from_fsspec(self.web, f"{self.base}/{key}")
            out += [float(x) for x in self.files[key][0, point, at:stop].ravel()]
            h += stop - at
        return out

    def day(self, city, date):
        """Rain in mm and the hottest hour in C, for one calendar day in Malaysia."""
        point, grid_m, city_m = POINTS[city]
        start = dt.datetime.combine(date, dt.time()) - KL
        first = int((start - EPOCH).total_seconds() // 3600)
        rain = self._hours("precipitation", point, first, 24)
        temp = self._hours("temperature_2m", point, first, 24)
        return summarise(rain, temp, (grid_m - city_m) * LAPSE, f"{city} {date}")


def summarise(rain, temp, height_fix, where=""):
    if len(rain) != 24 or len(temp) != 24 or any(x != x for x in rain + temp):
        raise NotReady(f"{where}: some hours are missing")
    if min(rain) < 0 or sum(rain) > 700 or min(temp) < 5 or max(temp) > 48:
        raise BadReading(f"{where}: rain {sum(rain):.1f} mm, temperature {min(temp):.1f} to {max(temp):.1f} C")
    return round(sum(rain), 1), round(max(temp) + height_fix, 1)
