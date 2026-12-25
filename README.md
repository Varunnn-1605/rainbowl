# RainBowl

Replay page: a fundraising simulator with real weather and pretend money.

Weather data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), from the ECMWF IFS model. Fonts are under the SIL Open Font License; the licence files are in `fonts/`.

3D library: [three.js](https://threejs.org/) (MIT, licence in `js/vendor/`). The animals and landscapes were made for this project; the landscapes are imagined, not views of the real cities.

## The nightly job

`job/` adds each new day's weather to `data/` and prices each new month. GitHub runs it twice a day (`.github/workflows/nightly.yml`): 5:17 am in Malaysia, and 11:43 am in case the first run was late or skipped.

- It reads ECMWF's 9 km weather from Open-Meteo's [open database on AWS](https://registry.opendata.aws/open-meteo/) (CC BY 4.0).
- It adds a day only when all six cities are complete, and never changes a saved day or price.
- `job/state/log.csv` records every verdict. Each line carries a seal made from the line before it, so an old verdict can't be edited unnoticed.
