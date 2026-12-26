// Shared by the tests: a fresh book over real past weather.
import { readFileSync } from "node:fs";
import initSqlJs from "sql.js";
import { localDb } from "../src/local-db.js";
import { handle, run } from "../src/app.js";
import { pastWeather, nextDay } from "../src/source.js";

export const SQL = await initSqlJs();
const read = n => JSON.parse(readFileSync(process.env.RAINBOWL_DATA ? `${process.env.RAINBOWL_DATA}/${n}.json` : new URL(`../../data/${n}.json`, import.meta.url)));
export const days = read("days").days, prices = read("prices").prices;

/** A book opened on the last day before `from`, with all weather up to `to` ready but not yet billed. */
export async function start(from, to, options = {}) {
  const opened = nextDay(from, -1), full = await pastWeather(days, prices, opened, to); let upto = opened;
  const env = { DB: localDb(SQL), options, maxDays: 400, now: () => new Date(upto + (options.evening ? "T10:00:00Z" : "T20:00:00Z")),      // the evening of the last day in the book, or 4 am the day after
    source: async () => ({ ...full, data_to: upto, log: full.log.filter(l => l[0] <= upto) }) };
  const ask = async (method, path, body, key) => { const r = await handle(new Request("https://x/v1/" + path, { method, headers: key ? { authorization: "Bearer " + key } : {}, body: body && JSON.stringify(body) }), env); return { status: r.status, body: await r.json() }; };
  const all = async (sql, ...v) => (await env.DB.prepare(sql).bind(...v).all()).results, sum = async (sql, ...v) => (await env.DB.prepare(sql).bind(...v).first()).n ?? 0;
  const balance = a => sum("SELECT COALESCE((SELECT SUM(sen) FROM ledger WHERE dst = ?1), 0) - COALESCE((SELECT SUM(sen) FROM ledger WHERE src = ?1), 0) AS n", a);
  await run(env);
  return { env, full, ask, all, sum, balance, to: async d => { upto = d; return run(env); }, get upto() { return upto; } };
}
