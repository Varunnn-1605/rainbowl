# RainBowl

Rain and heat in Malaysian cities add a little to a capped monthly pledge for rescue animals. Real weather, pretend money.

- `index.html` replays any past month.
- `pledge.html` makes a pledge and follows it through a month. See [`service/README.md`](service/README.md) for how sign-up, payments and the permanent record work.

Shelter stays, used only to forecast how much to raise after day 100: [Austin Animal Center](https://data.austintexas.gov/d/9t4d-g238), City of Austin (public domain).

Weather data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), from the ECMWF IFS model. Fonts are under the SIL Open Font License; the licence files are in `fonts/`.

Libraries: [three.js](https://threejs.org/) and [sql.js](https://sql.js.org/) (both MIT, licences in `js/vendor/`). The animals and landscapes were made for this project; the landscapes are imagined, not views of the real cities.

## The nightly job

`job/` adds each new day's weather to `data/` and prices each new month. GitHub runs it twice a day (`.github/workflows/nightly.yml`): 5:17 am in Malaysia, and 11:43 am in case the first run was late or skipped.

- It reads ECMWF's 9 km weather from Open-Meteo's [open database on AWS](https://registry.opendata.aws/open-meteo/) (CC BY 4.0).
- It adds a day only when all six cities are complete, and never changes a saved day or price.
- `job/state/log.csv` records every verdict. Each line carries a seal made from the line before it, so an old verdict can't be edited unnoticed.
- It writes `data/latest.json`, a small sealed copy of the last 45 days, for the pledge service. If the service is online, it also copies the record's daily seals to `data/record.csv`.
