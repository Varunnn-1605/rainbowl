// The pledge rules. Pure functions: same input, same output, no page and no clock.
// All money is in whole sen (RM1 = 100 sen), so nothing is lost to decimals.

export const PAYOUT = 0.95;          // rescuers are promised 95% of forecast income
export const STORM = "S", RAIN = "R", HOT = "H", CALM = "-";

/** Which verdicts add to a bill. "both" is rain or shine, "rain" ignores hot days. */
export const PAYS = { both: new Set([STORM, RAIN, HOT]), rain: new Set([STORM, RAIN]) };

/** Price of one weather day. The notebook's forecast says how many days should reach the limit. */
export function priceOf(limit, daysToLimit) {
  return Math.floor(limit / daysToLimit + 1e-9);
}

/** What today adds to one donor's bill. The bill can never pass the limit. */
export function chargeOf(verdict, trigger, price, billed, limit) {
  return PAYS[trigger].has(verdict) ? Math.min(price, limit - billed) : 0;
}

/** A sponsor doubles today's pledges on storm days until the pot is empty. */
export function matchOf(verdict, pledgedToday, pot) {
  return verdict === STORM ? Math.min(pledgedToday, pot) : 0;
}

/**
 * Share money between animals: raise the emptiest bowl first, then the next emptiest,
 * and never give an animal more than it costs. Returns what each one gets and what is left.
 */
export function dispatch(animals, money) {
  const need = level => animals.reduce((sum, a) => sum + Math.max(0, level * a.cost - a.have), 0);
  let low = 0, high = 1;                                   // the level every bowl is raised to
  if (need(1) <= money) low = 1;
  else for (let i = 0; i < 50; i++) { const mid = (low + high) / 2; need(mid) <= money ? low = mid : high = mid; }
  const gets = animals.map(a => Math.max(0, Math.floor(low * a.cost - a.have + 1e-6)));
  let left = money - gets.reduce((a, b) => a + b, 0);
  for (let i = 0; i < animals.length && left > 0; i++) {   // hand out the last few sen lost to rounding
    const spare = Math.min(left, 1, animals[i].cost - animals[i].have - gets[i]);
    if (spare > 0) { gets[i] += spare; left -= spare; }
  }
  return { gets, left };
}

/** Month end. Rescuers get what they were promised, and the reserve takes or fills the difference. */
export function settle({ pledged, matched, expected, limit, donors }) {
  const promised = Math.round(PAYOUT * expected * limit * donors);
  return { promised, toReserve: pledged - promised, paid: promised + matched };
}
