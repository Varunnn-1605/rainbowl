// How long will an animal need care? The wait-time model from the notebook, small enough to run in the page.
// It adds up what each fact in the listing says, then turns the sums into five chances.
export const FOOD = { 1: 300, 2: 200 };        // assumed food cost in sen a day: a dog, a cat
export const MONTH = 30;                       // days of food in one top-up
// Extra days an animal waits, on average, once it passes day 100. An estimate, used only to forecast how much to raise:
// Malaysian listings leave at a pace that gives about 100 more days, and Austin's shelter records give 121 for dogs and 75 for cats.
export const LATER = 100;
export const STAGES = ["the same day", "within a week", "within a month", "within 3 months", "still waiting after 100 days"];
const FACTS = { age: ["Age", "band"], breed: ["Type", "Breed1", "Breed2"], photos: ["PhotoAmt", "VideoAmt"], sterilized: ["Sterilized"], vaccinated: ["Vaccinated", "Dewormed"], quantity: ["Quantity"], text: ["words", "named"], place: ["State"], fee: ["Fee"], gender: ["Gender"], size: ["MaturitySize"], health: ["Health"] };

const pulls = (m, x) => {                      // for each column: how far it moves the five sums away from an average listing
  const out = {}, band = m.bands.filter(b => x.Age > b).length;
  for (const [c, t] of Object.entries(m.codes)) out[c] = t[c === "band" ? band : x[c]] ?? t.rare;
  for (const [c, n] of Object.entries(m.numbers)) { const v = (m.logs.includes(c) ? Math.log1p(x[c]) : x[c]) - n.from; out[c] = n.by.map(w => w * v); }
  return out;
};
const chances = sums => { const top = Math.max(...sums), e = sums.map(s => Math.exp(s - top)), all = e.reduce((a, b) => a + b); return e.map(v => v / all); };
const daysOf = (m, p) => p.reduce((a, v, i) => a + v * m.days[i], 0);

/** Five chances, the days to plan for, and what each fact did: the change in days if only that fact were average. */
export function estimate(m, x) {
  const pull = pulls(m, x), add = skip => Object.entries(pull).reduce((s, [c, w]) => skip?.includes(c) ? s : s.map((v, i) => v + w[i]), m.base);
  const p = chances(add()), days = daysOf(m, p);
  const why = Object.entries(FACTS).map(([fact, cols]) => ({ fact, days: days - daysOf(m, chances(add(cols))) })).sort((a, b) => Math.abs(b.days) - Math.abs(a.days));
  return { p, days, why, typical: daysOf(m, chances(m.base)), forecast: days + p[4] * LATER };
}
/** What an animal costs: food for the planned days, plus any vet work. In sen. */
export const costOf = (days, x, vet = 0) => Math.round(days) * FOOD[x.Type] * x.Quantity + vet;
/** Food paid for an animal still waiting on this day: the plan first, then a month at a time once the plan has run out. In sen. */
export function paidBy(day, days, x) {
  const first = costOf(days, x), month = costOf(MONTH, x), topUps = Math.max(0, Math.ceil((day - Math.round(days)) / MONTH));
  return { first, month, topUps, total: first + topUps * month };
}
/** Split 100 beads between the five stages so they always add up to 100. */
export function beads(p) {
  const n = p.map(v => Math.floor(v * 100)), order = p.map((v, i) => [v * 100 - n[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0, left = 100 - n.reduce((a, b) => a + b); k < left; k++) n[order[k][1]]++;
  return n;
}
