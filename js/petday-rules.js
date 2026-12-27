// The sums and dates behind a pet's day. No page, no picture: easy to test and to explain.
import { feeOf } from "../service/src/pay.js";
export const GIFTS = [500, 1000, 2000, 5000];                      // sen
export const NOTICE = 7;                                           // days between the reminder and the day
const two = n => String(n).padStart(2, "0"), leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const longest = m => m === 2 ? 29 : [4, 6, 9, 11].includes(m) ? 30 : 31;
/** The date a yearly day falls on. 29 February is kept on the 28th in ordinary years. */
export const inYear = (y, m, d) => `${y}-${two(m)}-${two(m === 2 && d === 29 && !leap(y) ? 28 : d)}`;
export const shift = (iso, days) => new Date(Date.parse(iso + "T00:00:00Z") + days * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** The next time the day comes round after today, when the reminder goes out, and how many years it makes. */
export function nextDay({ day, month, year = null }, today) {
  if (year && inYear(year, month, day) > today) return { error: "That day hasn't happened yet. Check the year." };
  const y = +today.slice(0, 4), date = inYear(y, month, day) > today ? inYear(y, month, day) : inYear(y + 1, month, day), asked = shift(date, -NOTICE);
  return { date, remind: asked > today ? asked : today, soon: asked <= today, years: year ? +date.slice(0, 4) - year : null };
}

/** The same day in words: before it, on it, and for the card afterwards. */
export function words(pet, occasion, years, friend) {
  const n = years === 1 ? "1 year" : `${years} years`;
  if (occasion === "birthday") return years ? { ahead: on => `${pet} turns ${years} on ${on}.`, title: `${pet} turns ${years}`, card: `${pet} turned ${years}, so ${friend} is getting dinner` } : { ahead: on => `${pet}'s birthday is on ${on}.`, title: `${pet}'s birthday`, card: `It's ${pet}'s birthday, so ${friend} is getting dinner` };
  return years ? { ahead: on => `On ${on}, it's ${n} since ${pet} came home.`, title: `${pet} came home ${n} ago`, card: `${pet} came home ${n} ago, so ${friend} is getting dinner` } : { ahead: on => `${on} is the day ${pet} came home.`, title: `The day ${pet} came home`, card: `It's the day ${pet} came home, so ${friend} is getting dinner` };
}

/** One month's bill with a gift in it: one payment and one card fee, against paying the two separately. */
export function billWith(weather, gift, limit) {
  const total = weather + gift, fee = feeOf(total), apart = feeOf(weather) + feeOf(gift);
  return { total, fee, apart, saved: apart - fee, left: total - fee, most: limit + gift };
}
