// The money tests. Every one runs on real past weather.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { start, days, prices } from "./kit.mjs";
import { run } from "../src/app.js";
import { billDay, closeMonth, sealDay, payAgain } from "../src/book.js";
import { firstBroken } from "../src/seal.js";
import { weatherSeal, daysIn, linesOf } from "../src/source.js";
import { feeOf } from "../src/pay.js";
import { playMonth } from "../../js/replay.js";
import { dispatch, PAYOUT } from "../../js/rules.js";

const CITIES = Object.keys(days).sort();
const open = async (b, city, limit_sen = 2000, method = "works") => { const r = await b.ask("POST", "pledges", { city, limit_sen, method }); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; };

test("every bill equals the Replay page's bill, for 6 cities, 5 limits and 6 months", async () => {
  for (const month of ["2020-07", "2023-02", "2024-04", "2025-03", "2026-02", "2026-11"]) {
    const b = await start(month + "-01", `${month}-${daysIn(month)}`, { evening: true }), mine = [];
    for (const city of CITIES) for (const limit of [1000, 1500, 2000, 7500, 20000]) mine.push([await open(b, city, limit), city, limit]);
    await b.to(`${month}-${daysIn(month)}`);
    for (const [p, city, limit] of mine) {
      const page = playMonth({ days, prices }, { city, month, trigger: "both", limit, donors: 1, pot: 0, animals: [{ cost: 1, have: 0 }] }).frames;
      const lines = await b.all("SELECT date, sen FROM ledger WHERE pledge = ? AND kind = 'bill' ORDER BY date", p.id);
      assert.deepEqual(lines.map(l => [+l.date.slice(8), l.sen]), page.filter(f => f.charge > 0).map(f => [f.day, f.charge]), `${city} ${month} ${limit}`);
    }
  }
});

test("money is never made or lost, and the working accounts end every month empty", async () => {
  const b = await start("2025-10-01", "2026-11-30"); for (const c of CITIES) await open(b, c, 5000, c === "Kuching" ? "fails" : "works");
  for (const m of ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]) {
    await b.to(`${m}-${daysIn(m)}`);
    for (const a of ["bank", "owed", "held"]) assert.equal(await b.balance(a), 0, `${a} after ${m}`);
    for (const a of ["pot", "reserve", "unpaid", "fees"]) assert.ok(await b.balance(a) >= 0, `${a} after ${m}`);
    const r = (await b.all("SELECT * FROM month WHERE month = ?", m))[0], to = async k => b.sum("SELECT SUM(sen) AS n FROM ledger WHERE kind = ? AND date LIKE ?", k, m + "%");
    assert.equal(r.pledged, r.cleared + r.failed); assert.equal(await to("animal"), r.paid); assert.equal(r.cleared - r.fees + r.matched, r.paid + r.to_reserve, m);
  }
  const names = (await b.all("SELECT src AS a FROM ledger UNION SELECT dst FROM ledger")).map(r => r.a); let total = 0; for (const n of names) total += await b.balance(n); assert.equal(total, 0);
  assert.equal(await b.balance("outside"), -90000, "only the opening money comes from outside");
});

test("the balances the database keeps equal the sum of every line, on every kind of day", async () => {
  const b = await start("2025-10-01", "2026-01-31"); const late = await open(b, "Kuala Lumpur", 5000, "fails"); for (const c of CITIES) await open(b, c, 3000);
  const added = `SELECT name, SUM(sen) AS sen FROM (SELECT CASE WHEN dst LIKE 'donor:%' THEN 'donors' ELSE dst END AS name, sen FROM ledger UNION ALL SELECT CASE WHEN src LIKE 'donor:%' THEN 'donors' ELSE src END, -sen FROM ledger) GROUP BY name ORDER BY name`;
  const check = async why => { const kept = await b.all("SELECT name, sen FROM account ORDER BY name"); assert.deepEqual(kept, await b.all(added), why); const { body } = await b.ask("GET", "book"); assert.deepEqual(body.accounts, Object.fromEntries(kept.map(k => [k.name, k.sen])));
    for (const [k, kind] of [["pledged", "bill"], ["matched", "match"]]) assert.equal(body.month[k], await b.sum("SELECT SUM(sen) AS n FROM ledger WHERE kind = ? AND date >= ?", kind, body.month.month), `${k} ${why}`); };
  await check("opening day"); for (const d of ["2025-10-01", "2025-10-17", "2025-10-31", "2025-11-01", "2025-11-30"]) { await b.to(d); await check(d); }
  assert.equal((await b.ask("PATCH", "pledges/" + late.id, { method: "works" }, late.key)).status, 200); assert.equal((await b.ask("POST", `pledges/${late.id}/pay`, null, late.key)).status, 200); await check("a late payment");
  await b.to("2026-01-31"); await check("four months in");
});

test("a month worked out again by hand, line by line", async () => {
  const month = "2024-04", b = await start(month + "-01", "2024-04-30"); await b.to("2024-04-30");
  let pot = 60000; const bill = {}, held = {}, limit = {}, people = await b.all("SELECT * FROM pledge ORDER BY id");
  for (let d = 0; d < 30; d++) { let today = Math.min(15000, pot), used = 0;
    for (const p of people) { const w = days[p.city], i = (Date.parse(month + "-01") - Date.parse(w.start)) / 864e5 + d, rate = Math.floor(p.limit_sen / prices[p.city][month].both.days_to_limit + 1e-9); limit[p.id] = p.limit_sen;
      const c = w.verdict[i] === "-" ? 0 : Math.min(rate, p.limit_sen - (bill[p.id] ?? 0)); bill[p.id] = (bill[p.id] ?? 0) + c;
      if (w.verdict[i] === "S") { const m = Math.min(c, today); today -= m; used += m; held[p.id] = (held[p.id] ?? 0) + m; } } pot -= used; }
  const ok = people.filter(p => p.method === "works"), add = f => ok.reduce((t, p) => t + f(p), 0), net = add(p => bill[p.id] ? bill[p.id] - feeOf(bill[p.id]) : 0), matched = add(p => held[p.id] ?? 0);
  const promised = Math.round(PAYOUT * people.reduce((t, p) => { const e = Math.floor(p.limit_sen * prices[p.city][month].both.expected); return t + e - feeOf(e); }, 0)), r = (await b.all("SELECT * FROM month"))[0];
  assert.equal(r.cleared - r.fees, net); assert.equal(r.matched, matched); assert.equal(r.promised, promised);
  const paid = Math.min(promised, net + 30000), animals = (await b.all("SELECT id, cost_sen AS cost, have_sen AS have FROM animal ORDER BY rowid")), { gets, left } = dispatch(animals, paid + matched);
  for (let i = 0; i < 6; i++) assert.equal(await b.balance("animal:" + animals[i].id), gets[i], animals[i].id);
  assert.equal(await b.balance("reserve"), 30000 + net - paid + left); assert.equal(await b.balance("pot"), pot + people.filter(p => p.method === "fails").reduce((t, p) => t + (held[p.id] ?? 0), 0));
});

test("running it twice, late, or two at once changes nothing", async () => {
  const daily = await start("2026-03-01", "2026-04-10"), late = await start("2026-03-01", "2026-04-10");
  for (let d = 1; d <= 31; d++) { await daily.to(`2026-03-${String(d).padStart(2, "0")}`); await run(daily.env); }
  await daily.to("2026-04-10"); await late.to("2026-04-10");
  const book = b => b.all("SELECT * FROM ledger ORDER BY ref"); assert.deepEqual(await book(daily), await book(late));
  assert.deepEqual(await daily.all("SELECT * FROM day"), await late.all("SELECT * FROM day"));
  assert.deepEqual((await run(late.env)).added, []);
  const two = await start("2026-03-01", "2026-04-10"); two.env.source = late.env.source; await Promise.allSettled([run(two.env), run(two.env), run(two.env)]); await run(two.env); assert.deepEqual(await book(two), await book(late));
});

test("a run that dies halfway is finished by the next one", async () => {
  const whole = await start("2026-01-30", "2026-02-02"), cut = await start("2026-01-30", "2026-02-02"); await whole.to("2026-02-02");
  await cut.to("2026-01-30"); const lines = linesOf(cut.full, "2026-01-31"); await billDay(cut.env.DB, "2026-01-31", lines, lines.at(-1)[7]);     // billed, then the power went out
  await cut.to("2026-02-02"); assert.equal((await cut.all("SELECT * FROM month")).length, 1, "January was closed");
  assert.deepEqual(await cut.all("SELECT * FROM ledger ORDER BY ref"), await whole.all("SELECT * FROM ledger ORDER BY ref")); assert.deepEqual(await cut.all("SELECT * FROM day"), await whole.all("SELECT * FROM day"));
});

test("the database refuses bills past the limit, overdrawn accounts and edits", async () => {
  const b = await start("2024-11-01", "2024-12-05"), p = await open(b, "Kota Bharu", 1000); await b.to("2024-12-05");
  const put = (ref, date, kind, src, dst, sen, pledge = null) => b.env.DB.prepare("INSERT INTO ledger VALUES (?,?,?,?,?,?,?)").bind(ref, date, kind, src, dst, sen, pledge).run();
  await assert.rejects(put("x", "2024-12-06", "bill", "donor:" + p.id, "owed", 5000, p.id), /never pass the donor's limit/);
  await assert.rejects(put("x", "2024-12-06", "match", "pot", "held", 9e6), /does not hold enough/); await assert.rejects(put("x", "2024-12-06", "seed", "outside", "pot", -5), /CHECK/);
  await assert.rejects(put("x", "2024-12-01", "seed", "outside", "pot", 5), /already sealed/);
  await assert.rejects(b.env.DB.prepare("UPDATE ledger SET sen = 1").run(), /never be changed/); await assert.rejects(b.env.DB.prepare("DELETE FROM ledger").run(), /never be deleted/);
  await assert.rejects(b.env.DB.prepare("UPDATE day SET seal = 'x'").run(), /never be changed/); await assert.rejects(b.env.DB.prepare("DELETE FROM day").run(), /never be deleted/);
});

test("a failed payment pauses the pledge, the reserve covers it, and paying later pays the reserve back once", async () => {
  const b = await start("2026-11-01", "2026-12-20"), p = await open(b, "Kuala Lumpur", 5000, "fails"); await b.to("2026-12-05");
  let me = (await b.ask("GET", "pledges/" + p.id, null, p.key)).body; const due = me.payments[0]; assert.equal(due.status, "failed"); assert.equal(me.pledge.status, "payment"); assert.ok(me.days.every(d => d.sen === 0), "nothing billed in December");
  assert.equal(await b.sum("SELECT COUNT(*) AS n FROM ledger WHERE pledge = ? AND kind = 'release'", p.id), 0); assert.equal((await b.ask("POST", `pledges/${p.id}/pay`, {}, p.key)).status, 409);
  assert.equal((await b.ask("PATCH", "pledges/" + p.id, { status: "paused" }, p.key)).status, 200); assert.equal((await b.ask("PATCH", "pledges/" + p.id, { status: "on" }, p.key)).status, 409);
  await b.ask("PATCH", "pledges/" + p.id, { method: "works" }, p.key); const before = await b.balance("reserve");
  assert.equal((await b.ask("POST", `pledges/${p.id}/pay`, {}, p.key)).status, 200); assert.equal((await b.ask("POST", `pledges/${p.id}/pay`, {}, p.key)).status, 200); await payAgain(b.env.DB, p.id);
  assert.equal(await b.balance("reserve") - before, due.sen - feeOf(due.sen)); await b.ask("PATCH", "pledges/" + p.id, { status: "on" }, p.key); await b.to("2026-12-20");
  me = (await b.ask("GET", "pledges/" + p.id, null, p.key)).body; assert.equal(me.pledge.status, "on"); assert.equal(me.payments[0].status, "paid"); assert.ok(me.days.some(d => d.sen > 0), "billed again");
});

test("rescuers never get money that isn't there", async () => {
  const b = await start("2026-09-01", "2026-09-30"); const res = await b.balance("reserve");
  await b.env.DB.batch([b.env.DB.prepare("INSERT INTO ledger VALUES ('drain','2026-09-01','reserve','reserve','outside',?,NULL)").bind(res - 100)]); await b.to("2026-09-30");
  await b.env.DB.prepare("SELECT 1").all(); assert.ok(await b.balance("reserve") >= 0); assert.equal(await b.balance("bank"), 0);
  const r = (await b.all("SELECT * FROM month"))[0]; assert.ok(r.paid - r.matched <= r.cleared - r.fees + 100);
});

test("changing one number breaks the record from that day on", async () => {
  const b = await start("2026-10-01", "2026-11-30"); await b.to("2026-11-30"); const oct = (await b.ask("GET", "record/2026-10")).body, nov = (await b.ask("GET", "record/2026-11")).body;
  assert.equal(await firstBroken(oct.days, oct.previous), null); assert.equal(await firstBroken(nov.days, nov.previous), null); assert.equal(nov.previous, oct.days.at(-1).seal);
  const bent = structuredClone(nov.days), day = bent.find(d => d.lines.length); day.lines[0].sen += 1; assert.equal(await firstBroken(bent, nov.previous), day.date);
  const gone = structuredClone(nov.days); gone.find(d => d.lines.length > 2).lines.pop(); assert.notEqual(await firstBroken(gone, nov.previous), null);
  const cut = structuredClone(nov.days); cut.splice(5, 1); assert.equal(await firstBroken(cut, nov.previous), "2026-11-07");
});

test("weather that was edited, misjudged, incomplete or out of order is never billed", async () => {
  const cases = { "the log was changed": l => { l[2] = "45.0"; }, "judged wrongly": async (l, log, i) => { l[5] = l[5] === "-" ? "R" : "-"; let s = log[i - 1][7]; for (const x of log.slice(i)) s = x[7] = await weatherSeal(s, x); }, "all six cities": (l, log, i) => log.splice(i, 1), "log was changed": (l, log, i) => { [log[i], log[i + 1]] = [log[i + 1], log[i]]; } };
  for (const [why, spoil] of Object.entries(cases)) {
    const b = await start("2026-06-01", "2026-06-03"), log = b.full.log, i = log.findIndex(l => l[0] === "2026-06-02"); await spoil(log[i], log, i);
    await assert.rejects(b.to("2026-06-03"), new RegExp(why.replace("the log", "log")), why); assert.equal((await b.all("SELECT MAX(date) AS d FROM day"))[0].d, "2026-06-01"); assert.equal(await b.sum("SELECT COUNT(*) AS n FROM ledger WHERE date > '2026-06-01'"), 0);
  }
});

test("the weather seals match the ones Python wrote in the real nightly log", async () => {
  const rows = readFileSync(process.env.RAINBOWL_LOG ?? ["../../job/state/log.csv", "../../../job/state/log.csv"].map(f => new URL(f, import.meta.url)).find(existsSync), "utf8").trim().split("\n").slice(1).map(l => l.split(",")); assert.ok(rows.length >= 6); let s = "";
  for (const r of rows) { assert.equal(await weatherSeal(s, r), r[7], `${r[0]} ${r[1]}`); s = r[7]; }
});

test("a new pledge starts tomorrow, joins at the month's price, and its limit follows the rules", async () => {
  const b = await start("2026-11-01", "2026-12-20"); await b.to("2026-11-10"); const p = await open(b, "Kota Bharu", 6000), get = async () => (await b.ask("GET", "pledges/" + p.id, null, p.key)).body, set = c => b.ask("PATCH", "pledges/" + p.id, c, p.key);
  assert.equal(p.pledge.created_on, "2026-11-11"); assert.equal(p.pledge.starts_on, "2026-11-12"); assert.equal(p.next.rate_sen, Math.floor(6000 / prices["Kota Bharu"]["2026-11"].both.days_to_limit));
  await b.to("2026-11-20"); let me = await get(); assert.equal(me.days[0].date, "2026-11-12"); const billed = me.days.reduce((t, d) => t + d.sen, 0); assert.ok(billed > 0);
  await set({ limit_sen: 9000 }); assert.equal((await get()).terms[0].limit_sen, 6000, "a higher limit waits for next month");
  await set({ limit_sen: 1000 }); me = await get(); assert.equal(me.terms[0].limit_sen, Math.max(1000, billed), "a lower one counts now, but not below the bill"); await b.to("2026-11-30"); me = await get(); assert.ok(me.payments[0].sen <= Math.max(1000, billed));
  await b.to("2026-12-01"); assert.equal((await get()).terms[1].limit_sen, 1000); await set({ status: "paused" }); await b.to("2026-12-10"); assert.equal((await get()).days.slice(1).reduce((t, d) => t + d.sen, 0), 0);
  await set({ status: "on" }); await b.to("2026-12-18"); assert.ok((await get()).days.some(d => d.date > "2026-12-10" && d.sen > 0)); await set({ status: "stopped" }); assert.equal((await set({ status: "on" })).status, 409);
  const e = (await b.all("SELECT expected_sen, limit_sen FROM term WHERE pledge = ? AND month = '2026-12'", p.id))[0]; assert.ok(e.expected_sen <= e.limit_sen);
});

test("bad requests are refused and nothing private leaks", async () => {
  const b = await start("2026-12-01", "2026-12-05"), p = await open(b, "Kuching"), bad = async (code, ...a) => { const r = await b.ask(...a); assert.equal(r.status, code, JSON.stringify([a, r.body])); assert.ok(r.body.error); };
  for (const body of [{}, { city: "Penang", limit_sen: 2000, method: "works" }, { city: "Kuching", limit_sen: 900, method: "works" }, { city: "Kuching", limit_sen: 20100, method: "works" }, { city: "Kuching", limit_sen: 2050, method: "works" }, { city: "Kuching", limit_sen: "2000", method: "works" }, { city: "Kuching", limit_sen: 2000, method: "visa" }, [1], { city: "x".repeat(2000) }]) assert.ok([400, 413].includes((await b.ask("POST", "pledges", body)).status), JSON.stringify(body).slice(0, 60));
  await bad(404, "GET", "pledges/" + p.id); await bad(404, "GET", "pledges/" + p.id, null, "wrong"); await bad(404, "GET", "pledges/test-01", null, ""); await bad(404, "PATCH", "pledges/' OR 1=1 --", { limit_sen: 1000 }, p.key); await bad(404, "DELETE", "pledges/" + p.id, null, p.key); await bad(400, "GET", "record/2026-13"); await bad(400, "PATCH", "pledges/" + p.id, { status: "admin" }, p.key); await bad(400, "PATCH", "pledges/" + p.id, { id: "x" }, p.key);
  await b.to("2026-12-05"); const open_ = JSON.stringify([(await b.ask("GET", "book")).body, (await b.ask("GET", "record/2026-12")).body, (await b.ask("GET", "seals")).body]), mine = JSON.stringify((await b.ask("GET", "pledges/" + p.id, null, p.key)).body);
  const hash = (await b.all("SELECT key_hash AS h FROM pledge WHERE id = ?", p.id))[0].h; for (const text of [open_, mine]) { assert.ok(!text.includes(p.key)); assert.ok(!text.includes(hash)); }
});

test("the real file from last night's job opens a book, and the next day can be billed on it", async () => {
  const source = JSON.parse(readFileSync(process.env.RAINBOWL_LATEST ?? new URL("../../data/latest.json", import.meta.url))), b = await start("2026-12-01", "2026-12-01"), { localDb } = await import("../src/local-db.js"), { SQL } = await import("./kit.mjs");
  const env = { ...b.env, DB: localDb(SQL), source: async () => source }; assert.deepEqual(await run(env), { added: [], complete_to: source.data_to, behind: 0 });
  const next = new Date(Date.parse(source.data_to) + 864e5).toISOString().slice(0, 10), month = next.slice(0, 7), log = [...source.log]; let seal = log.at(-1)[7];
  for (const city of CITIES) { const l = [next, city, "25.0", "30.0", String(prices[city][month]?.hot_c ?? 33), "S", "now"]; l.push(seal = await weatherSeal(seal, l)); log.push(l); }
  source.prices[month] ??= Object.fromEntries(CITIES.map(c => [c, { days_to_limit: 20, expected: .9, p10: 10, p50: 15, p90: 20, hot_c: 33 }])); env.source = async () => ({ ...source, data_to: next, log });
  assert.equal((await run(env)).complete_to, next); const n = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(sen) AS sen FROM ledger WHERE kind = 'match'").first(); assert.ok(n.n > 40 && n.sen <= 15000);
});
