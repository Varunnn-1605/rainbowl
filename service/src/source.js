// The weather the service bills on. It comes only from the public log that the nightly job writes,
// and every line is checked before it is used, so nobody can send in a made-up rainy day.
import { sha256 } from "./seal.js";
import { STORM, RAIN, HOT, CALM } from "../../js/rules.js";

export const STORM_MM = 20, RAIN_MM = 10;
export const judge = (rain, tmax, hotFrom) => rain >= STORM_MM ? STORM : rain >= RAIN_MM ? RAIN : tmax >= hotFrom ? HOT : CALM;

/** The nightly job seals each line with the seal of the line before it. Same recipe as nightly.py. */
export const weatherSeal = async (previous, line) => (await sha256(previous + "|" + line.slice(0, 7).join("|"))).slice(0, 20);

/** Lines of one day: [date, city, rain_mm, tmax_c, hot_from_c, verdict, judged_at, seal], all text. */
export function linesOf(source, date) { return source.log.filter(l => l[0] === date); }

/** Throws if the day was changed, is out of order, or was judged wrongly. Returns the day's last seal. */
export async function checkDay(lines, previous) {
  if (lines.length !== 6 || new Set(lines.map(l => l[1])).size !== 6) throw new Error("the weather log doesn't have all six cities");
  for (const l of lines) {
    if (l[7] !== await weatherSeal(previous, l)) throw new Error(`the weather log was changed at ${l[0]} ${l[1]}`);
    if (l[5] !== judge(+l[2], +l[3], +l[4])) throw new Error(`the weather was judged wrongly at ${l[0]} ${l[1]}`);
    previous = l[7];
  }
  return previous;
}

/** Real past weather in the same shape, for the practice copy in the browser. */
export async function pastWeather(days, prices, from, to) {
  const log = [], months = {}; let seal = "practice";
  for (let d = from; d <= to; d = nextDay(d)) {
    const m = d.slice(0, 7); months[m] ??= Object.fromEntries(Object.entries(prices).map(([c, p]) => [c, { hot_c: p[m].hot_c, ...p[m].both }]));
    for (const city of Object.keys(days).sort()) {
      const w = days[city], i = (Date.parse(d) - Date.parse(w.start)) / 864e5, tmax = w.tmax_c[i]; let hot = prices[city][m].hot_c;
      if (w.verdict[i] === HOT) hot = Math.min(hot, tmax); else if (w.verdict[i] === CALM && tmax >= hot) hot = tmax + .04;      // old days were judged before the threshold was rounded to 0.1
      const line = [d, city, String(w.rain_mm[i]), String(tmax), String(hot), w.verdict[i], "practice"];
      line.push(seal = await weatherSeal(seal, line)); log.push(line);
    }
  }
  return { data_to: to, prices: months, log };
}

export const nextDay = (date, n = 1) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
export const daysIn = month => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
