// Turns the data files and the visitor's settings into a list of days. Still no page in here.
import { PAYS, STORM, priceOf, chargeOf, matchOf, dispatch, settle } from "./rules.js";

const DAY = 864e5;
const utc = iso => Date.parse(iso + "T00:00:00Z");
export const daysIn = month => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();

/** The weather readings for one city and month. A month in progress simply has fewer days. */
export function weatherOf(data, city, month) {
  const w = data.days[city], from = (utc(month + "-01") - utc(w.start)) / DAY, out = [];
  for (let i = 0; i < daysIn(month) && from + i < w.verdict.length; i++)
    out.push({ day: i + 1, rain: w.rain_mm[from + i], tmax: w.tmax_c[from + i], verdict: w.verdict[from + i] });
  return out;
}

/** Play one month. Entry 0 is the evening before it starts, entry n is the state after day n. */
export function playMonth(data, s) {
  const card = data.prices[s.city][s.month], forecast = card[s.trigger];
  const price = priceOf(s.limit, forecast.days_to_limit), weather = weatherOf(data, s.city, s.month);
  let billed = 0, pledged = 0, matched = 0, pot = s.pot, count = 0;
  const fill = money => dispatch(s.animals, money);
  const frames = [{ day: 0, billed, pledged, matched, pot, count, ...fill(0) }];
  for (const w of weather) {
    const charge = chargeOf(w.verdict, s.trigger, price, billed, s.limit), today = charge * s.donors, match = matchOf(w.verdict, today, pot);
    billed += charge; pledged += today; matched += match; pot -= match;
    if (PAYS[s.trigger].has(w.verdict)) count++;
    frames.push({ ...w, charge, today, match, billed, pledged, matched, pot, count, full: billed >= s.limit, ...fill(pledged + matched) });
  }
  const complete = weather.length === daysIn(s.month);
  const end = complete ? settle({ pledged, matched, expected: forecast.expected, limit: s.limit, donors: s.donors }) : null;
  return { frames, forecast, price, hotFrom: card.hot_c, complete, end: end && { ...end, ...fill(end.paid) } };
}

/** Share of the limit collected in every month, for the history chart. */
export function historyOf(data, { city, trigger, limit }) {
  return Object.entries(data.prices[city]).map(([month, card]) => {
    const weather = weatherOf(data, city, month), count = weather.filter(w => PAYS[trigger].has(w.verdict)).length;
    const bill = Math.min(limit, count * priceOf(limit, card[trigger].days_to_limit));
    return { month, count, share: bill / limit, complete: weather.length === daysIn(month) };
  });
}
