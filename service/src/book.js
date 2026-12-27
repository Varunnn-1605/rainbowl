// The book of money: bill a day, match a storm, close a month, seal the page.
// `db` is Cloudflare D1, or the same interface over SQLite in the browser and in the tests.
import { dispatch, PAYOUT } from "../../js/rules.js";
import { TABLES, RULES, BALANCE } from "./schema.js";
import { daySeal } from "./seal.js";
import { checkDay, linesOf, nextDay, daysIn } from "./source.js";
import { feeOf, FEE_SQL } from "./pay.js";

export const DAILY_POT_CAP = 15000;                         // the sponsor's pot can lose at most RM150 in a day
const SEED = { reserve: 30000, pot: 60000 };                // pretend opening money
const ANIMALS = [["kopi", "Kopi", "dog", "Food", 36000, 21600], ["santan", "Santan", "cat", "Food", 24000, 2400], ["roti", "Roti", "dog", "Food and skin treatment", 60000, 12000],
  ["kaya", "Kaya", "cat", "Food", 24000, 18000], ["kicap", "Kicap", "cat", "Surgery bill", 180000, 20000], ["onde", "Onde", "dog", "Food", 38000, 19000]];
const TEST_LIMITS = [2000, 1000, 3000, 2000, 5000, 1500, 2000, 1000, 2000, 3000];

const line = (db, ref, date, kind, src, dst, sen, pledge = null) => db.prepare("INSERT INTO ledger (ref, date, kind, src, dst, sen, pledge) VALUES (?,?,?,?,?,?,?)").bind(ref, date, kind, src, dst, sen, pledge);
export const lastDay = db => db.prepare("SELECT date, weather_seal, seal FROM day ORDER BY date DESC LIMIT 1").first();

/** Page one of the book: tables, animals, test donors and pretend opening money. */
export async function openBook(db, source, { testers = 60 } = {}) {
  const date = source.data_to, cities = [...new Set(source.log.map(l => l[1]))].sort(), first = source.log.at(-1);
  if (first[0] !== date) throw new Error("the weather log and its date don't agree");
  await db.batch([...TABLES, ...RULES].map(sql => db.prepare(sql)));
  const people = Array.from({ length: testers }, (_, i) => [`test-${String(i + 1).padStart(2, "0")}`, cities[i % 6], TEST_LIMITS[Math.floor(i / 6) % 10], i % 20 === 7 ? "fails" : "works", date, nextDay(date)]);
  await db.batch([
    db.prepare("INSERT INTO animal SELECT value->>0, value->>1, value->>2, value->>3, value->>4, value->>5 FROM json_each(?)").bind(JSON.stringify(ANIMALS)),
    db.prepare("INSERT INTO pledge (id, city, limit_sen, method, created_on, starts_on, test) SELECT value->>0, value->>1, value->>2, value->>3, value->>4, value->>5, 1 FROM json_each(?)").bind(JSON.stringify(people)),
    line(db, "seed:reserve", date, "seed", "outside", "reserve", SEED.reserve), line(db, "seed:pot", date, "seed", "outside", "pot", SEED.pot),
    db.prepare("INSERT INTO day (date, weather_seal) VALUES (?,?)").bind(date, first[7]),
  ]);
  await savePrices(db, source); await sealDay(db, date);
}

const savePrices = (db, source) => {
  const rows = Object.entries(source.prices).flatMap(([m, cities]) => Object.entries(cities).map(([c, p]) => [m, c, p.hot_c, p.days_to_limit, p.expected, p.p10, p.p50, p.p90]));
  return db.prepare("INSERT INTO price SELECT value->>0, value->>1, value->>2, value->>3, value->>4, value->>5, value->>6, value->>7 FROM json_each(?) WHERE true ON CONFLICT DO NOTHING").bind(JSON.stringify(rows)).run();   // a price that is set never changes
};

/** Work through every day the weather log has and the book doesn't. Safe to run twice, late, or at the same time as itself. */
export async function catchUp(db, source, maxDays = 5) {
  let last = await lastDay(db), done = [];
  if (!last.seal) await finishDay(db, last.date);           // a run stopped halfway: finish its last day first
  if (last.date < source.data_to) await savePrices(db, source);
  while (last.date < source.data_to && done.length < maxDays) {
    const date = nextDay(last.date), lines = linesOf(source, date), seal = await checkDay(lines, last.weather_seal);
    await billDay(db, date, lines, seal); await finishDay(db, date); last = { date, weather_seal: seal }; done.push(date);
  }
  return done;
}

/** What comes after the billing: on the last day of a month, close it. Then seal the day. */
async function finishDay(db, date) {
  const month = date.slice(0, 7), ends = +date.slice(8) === daysIn(month), first = await db.prepare("SELECT MIN(date) AS date FROM day").first();
  if (ends && first.date !== date && !await db.prepare("SELECT 1 FROM month WHERE month = ?").bind(month).first()) await closeMonth(db, date);
  await sealDay(db, date);
}

/** One day: write the weather down, bill every pledge in a city where it rained or was hot, double it on storm days. */
export function billDay(db, date, lines, weatherSeal) {
  const month = date.slice(0, 7), dim = daysIn(month), left = dim - +date.slice(8) + 1;
  return db.batch([
    db.prepare("INSERT INTO day (date, weather_seal) VALUES (?,?)").bind(date, weatherSeal),          // fails if this day is already in the book
    db.prepare("INSERT INTO weather SELECT value->>0, value->>1, CAST(value->>2 AS REAL), CAST(value->>3 AS REAL), value->>5 FROM json_each(?)").bind(JSON.stringify(lines)),
    // Fix the month's price for pledges that don't have one yet. A pledge that joins mid-month is expected to raise less.
    db.prepare(`INSERT INTO term SELECT p.id, ?1, p.limit_sen, CAST(p.limit_sen / c.days_to_limit + 1e-9 AS INTEGER), CAST(p.limit_sen * c.expected * ?2 / ?3 AS INTEGER) FROM pledge p JOIN price c ON c.city = p.city AND c.month = ?1
      WHERE p.status = 'on' AND p.starts_on <= ?4 AND NOT EXISTS (SELECT 1 FROM term t WHERE t.pledge = p.id AND t.month = ?1)`).bind(month, left, dim, date),
    db.prepare(`WITH due AS (SELECT p.id, t.rate_sen, t.limit_sen - COALESCE((SELECT SUM(sen) FROM ledger l WHERE l.pledge = p.id AND l.kind = 'bill' AND l.date >= ?2 AND l.date <= ?1), 0) AS room
        FROM pledge p JOIN term t ON t.pledge = p.id AND t.month = ?2 JOIN weather w ON w.city = p.city AND w.date = ?1 WHERE p.status = 'on' AND p.starts_on <= ?1 AND w.verdict <> '-')
      INSERT INTO ledger SELECT 'bill:' || id || ':' || ?1, ?1, 'bill', 'donor:' || id, 'owed', MIN(rate_sen, room), id FROM due WHERE room > 0 ORDER BY id`).bind(date, month),
    db.prepare(`WITH storm AS (SELECT l.pledge, l.sen, SUM(l.sen) OVER (ORDER BY l.pledge) - l.sen AS before FROM ledger l JOIN pledge p ON p.id = l.pledge JOIN weather w ON w.city = p.city AND w.date = l.date WHERE l.date = ?1 AND l.kind = 'bill' AND w.verdict = 'S'),
        pot AS (SELECT MIN(?2, ${BALANCE("'pot'")}) AS sen)
      INSERT INTO ledger SELECT 'match:' || pledge || ':' || ?1, ?1, 'match', 'pot', 'held', MIN(storm.sen, pot.sen - before), pledge FROM storm, pot WHERE pot.sen > before ORDER BY pledge`).bind(date, DAILY_POT_CAP),
  ]);
}

/** Month end: take the payments, pay the rescuers what was promised, and let the reserve take or fill the difference. */
export async function closeMonth(db, date) {
  const month = date.slice(0, 7), of = kind => `SELECT pledge, SUM(sen) AS sen FROM ledger WHERE kind = '${kind}' AND date >= ?1 AND date <= ?2 GROUP BY pledge`;
  const t = await db.prepare(`WITH b AS (${of("bill")}), m AS (${of("match")}), x AS (SELECT b.sen, ${FEE_SQL("b.sen")} AS fee, COALESCE(m.sen, 0) AS matched, p.method = 'works' AS ok FROM b JOIN pledge p ON p.id = b.pledge LEFT JOIN m ON m.pledge = b.pledge)
    SELECT COALESCE(SUM(sen), 0) AS pledged, COALESCE(SUM(sen * ok), 0) AS cleared, COALESCE(SUM(sen * (1 - ok)), 0) AS failed, COALESCE(SUM(fee * ok), 0) AS fees, COALESCE(SUM(matched * ok), 0) AS matched,
      (SELECT COALESCE(SUM(expected_sen - ${FEE_SQL("expected_sen")}), 0) FROM term WHERE month = ?1) AS expected, ${BALANCE("'reserve'")} AS reserve FROM x`).bind(month, date).first();
  const { results: animals } = await db.prepare("SELECT id, cost_sen AS cost, have_sen AS have FROM animal ORDER BY rowid").all();
  const net = t.cleared - t.fees, promised = Math.round(PAYOUT * t.expected), paid = Math.min(promised, net + t.reserve);   // never pay out money that isn't there
  const { gets, left } = dispatch(animals, paid + t.matched), toReserve = net - paid + left, note = (ref, kind, src, dst, sen) => sen > 0 ? [line(db, `${ref}:${month}`, date, kind, src, dst, sen)] : [];
  await db.batch([
    db.prepare("INSERT INTO month VALUES (?,?,?,?,?,?,?,?,?)").bind(month, t.pledged, t.cleared, t.failed, t.fees, t.matched, promised, paid - left + t.matched, toReserve),   // fails if the month is already closed
    db.prepare(`WITH b AS (${of("bill")}) INSERT INTO payment SELECT b.pledge, ?1, b.sen, CASE p.method WHEN 'works' THEN ${FEE_SQL("b.sen")} ELSE 0 END, CASE p.method WHEN 'works' THEN 'paid' ELSE 'failed' END, ?2 FROM b JOIN pledge p ON p.id = b.pledge`).bind(month, date),
    db.prepare("INSERT INTO ledger SELECT CASE status WHEN 'paid' THEN 'paid:' ELSE 'failed:' END || pledge || ':' || month, ?2, status, 'owed', CASE status WHEN 'paid' THEN 'bank' ELSE 'unpaid' END, sen, pledge FROM payment WHERE month = ?1 ORDER BY pledge").bind(month, date),
    db.prepare("INSERT INTO ledger SELECT 'fee:' || pledge || ':' || month, ?2, 'fee', 'bank', 'fees', fee_sen, pledge FROM payment WHERE month = ?1 AND fee_sen > 0 ORDER BY pledge").bind(month, date),
    // The sponsor only matches pledges that were really paid. The rest goes back in the pot.
    db.prepare(`WITH m AS (${of("match")}) INSERT INTO ledger SELECT CASE y.status WHEN 'paid' THEN 'release:' ELSE 'return:' END || m.pledge || ':' || ?1, ?2, CASE y.status WHEN 'paid' THEN 'release' ELSE 'return' END, 'held', CASE y.status WHEN 'paid' THEN 'bank' ELSE 'pot' END, m.sen, m.pledge FROM m JOIN payment y ON y.pledge = m.pledge AND y.month = ?1 ORDER BY m.pledge`).bind(month, date),
    db.prepare("UPDATE pledge SET status = 'payment' WHERE status IN ('on','paused') AND id IN (SELECT pledge FROM payment WHERE month = ? AND status = 'failed')").bind(month),
    ...note("reserve", "reserve", "reserve", "bank", -toReserve),
    ...animals.flatMap((a, i) => note(`animal:${a.id}`, "animal", "bank", `animal:${a.id}`, gets[i])),
    ...note("reserve", "reserve", "bank", "reserve", toReserve),
  ]);
}

/** Close the page: fingerprint the day's lines together with the seal before. After this the day can't be touched. */
export async function sealDay(db, date) {
  const [{ results: [day] }, { results: [before] }, { results: lines }] = await db.batch([
    db.prepare("SELECT date, weather_seal, seal FROM day WHERE date = ?").bind(date), db.prepare("SELECT seal FROM day WHERE date < ? ORDER BY date DESC LIMIT 1").bind(date),
    db.prepare("SELECT ref, kind, src, dst, sen FROM ledger WHERE date = ? ORDER BY ref").bind(date)]);
  if (day.seal) return day.seal;
  const seal = await daySeal(before?.seal ?? "", day, lines);
  const sum = kind => lines.reduce((t, l) => t + (l.kind === kind ? l.sen : 0), 0);
  await db.prepare("UPDATE day SET lines = ?, billed = ?, matched = ?, seal = ? WHERE date = ? AND seal IS NULL").bind(lines.length, sum("bill"), sum("match"), seal, date).run(); return seal;
}

/** A donor fixed their payment: collect the old bill. The reserve covered it, so the reserve gets it back. */
export async function payAgain(db, id) {
  const [{ results: due }, last] = [await db.prepare("SELECT month, sen FROM payment WHERE pledge = ? AND status = 'failed' ORDER BY month").bind(id).all(), await lastDay(db)], date = nextDay(last.date), work = [];
  for (const { month, sen } of due) {
    const fee = feeOf(sen);
    work.push(db.prepare("UPDATE payment SET status = 'paid', fee_sen = ?, tried_on = ? WHERE pledge = ? AND month = ? AND status = 'failed'").bind(fee, date, id, month),
      line(db, `late:${id}:${month}`, date, "late", "unpaid", "bank", sen, id), line(db, `latefee:${id}:${month}`, date, "fee", "bank", "fees", fee, id));
    if (sen > fee) work.push(line(db, `back:${id}:${month}`, date, "reserve", "bank", "reserve", sen - fee, id));
  }
  await db.batch([...work, db.prepare("UPDATE pledge SET status = 'on' WHERE id = ? AND status = 'payment'").bind(id)]);
}
