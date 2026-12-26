// The service: who may ask what, and what comes back. It runs on Cloudflare, and the same file runs in the browser as a practice copy.
// env.DB is the database, env.source() returns the public weather log, env.now() is the clock.
import { openBook, catchUp, payAgain, lastDay } from "./book.js";
import { sha256 } from "./seal.js";
import { nextDay, daysIn } from "./source.js";
import { METHODS } from "./pay.js";
import { priceOf } from "../../js/rules.js";

const LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";                       // no 0/o or 1/i/l to mix up
const code = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => LETTERS[b % 31]).join("");
const MAX_PLEDGES = 3000;                                                // keeps a flood of sign-ups inside the free database
class Refuse extends Error { constructor(status, message) { super(message); this.status = status; } }

const answer = (body, status = 200, seconds = 0) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": seconds ? `public, max-age=${seconds}` : "no-store",
  "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, PATCH, OPTIONS", "access-control-max-age": "86400", "x-content-type-options": "nosniff" } });

export async function handle(request, env) {
  try {
    if (request.method === "OPTIONS") return answer(null, 200);
    const [, version, what, id, act] = new URL(request.url).pathname.split("/"), go = `${request.method} ${what ?? ""}${id ? "/x" : ""}${act ? "/" + act : ""}`;
    if (version !== "v1") throw new Refuse(404, "Nothing here. Try /v1/book.");
    if (request.method !== "GET" && env.LIMITER && !(await env.LIMITER.limit({ key: request.headers.get("cf-connecting-ip") ?? "none" })).success) throw new Refuse(429, "Too many tries. Wait a minute.");
    switch (go) {
      case "POST run": return answer(await run(env));
      case "GET book": return answer(await book(env), 200, 60);
      case "GET record/x": return answer(await record(env, id), 200, 60);
      case "GET seals": return answer(await seals(env, new URL(request.url).searchParams.get("after") ?? ""), 200, 60);
      case "POST pledges": return answer(await create(env, await bodyOf(request)), 201);
      case "GET pledges/x": return answer(await show(env, await own(env, id, request)));
      case "PATCH pledges/x": return answer(await change(env, await own(env, id, request), await bodyOf(request)));
      case "POST pledges/x/pay": { const p = await own(env, id, request); if (p.method !== "works") throw new Refuse(409, "This pretend payment method still fails. Change it first."); await payAgain(env.DB, id); return answer(await show(env, await own(env, id, request))); }
      default: throw new Refuse(404, "Nothing here. Try /v1/book.");
    }
  } catch (e) {
    if (e instanceof Refuse) return answer({ error: e.message }, e.status);
    console.error(e); return answer({ error: "Something broke on our side. Nothing was charged." }, 500);
  }
}

/** Bring the book up to date. Anyone may call it: it only reads the public weather log and only ever adds the next day. */
export async function run(env) {
  const source = await env.source(), open = await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE name = 'day'").first();
  if (!open) await openBook(env.DB, source, env.options);
  const added = await catchUp(env.DB, source, env.maxDays), { date } = await lastDay(env.DB);
  return { added, complete_to: date, behind: Math.round((Date.parse(source.data_to) - Date.parse(date)) / 864e5) };
}

const today = env => new Date(env.now().getTime() + 288e5).toISOString().slice(0, 10);      // the date in Malaysia, UTC+8
async function bodyOf(request) {
  const text = await request.text(); if (text.length > 1000) throw new Refuse(413, "That is too long.");
  try { const b = JSON.parse(text); if (b && typeof b === "object" && !Array.isArray(b)) return b; } catch { /* refused below */ }
  throw new Refuse(400, "Send the details as JSON.");
}
function limitOf(b) { if (!Number.isInteger(b.limit_sen) || b.limit_sen < 1000 || b.limit_sen > 20000 || b.limit_sen % 100) throw new Refuse(400, "Pick a limit from RM10 to RM200, in whole ringgit."); return b.limit_sen; }
function methodOf(b) { if (!METHODS.includes(b.method)) throw new Refuse(400, "Pick one of the two pretend payment methods."); return b.method; }

async function create(env, b) {
  const known = await env.DB.prepare("SELECT 1 FROM price WHERE city = ?").bind(String(b.city)).first(); if (!known) throw new Refuse(400, "Pick one of the six cities.");
  const limit = limitOf(b), method = methodOf(b), created = today(env), { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM pledge").first();
  if (n >= MAX_PLEDGES) throw new Refuse(503, "The demo is full. You can still try the practice copy.");
  // It starts tomorrow, so nobody is billed for weather that has already happened.
  const id = code(6), key = code(26), last = await lastDay(env.DB), starts = [nextDay(created), nextDay(last.date)].sort()[1];
  await env.DB.prepare("INSERT INTO pledge (id, key_hash, city, limit_sen, method, created_on, starts_on) VALUES (?,?,?,?,?,?,?)").bind(id, await sha256(key), b.city, limit, method, created, starts).run();
  return { id, key, ...await show(env, await env.DB.prepare("SELECT * FROM pledge WHERE id = ?").bind(id).first()) };
}

/** Only the private link opens a pledge. A wrong key and a pledge that doesn't exist get the same answer. */
async function own(env, id, request) {
  const key = (request.headers.get("authorization") ?? "").replace(/^Bearer /, ""), p = await env.DB.prepare("SELECT * FROM pledge WHERE id = ?").bind(id).first();
  if (!p?.key_hash || await sha256(key) !== p.key_hash) throw new Refuse(404, "No pledge opens with this link."); return p;
}

async function change(env, p, b) {
  if (p.status === "stopped" && Object.keys(b).some(k => k !== "method")) throw new Refuse(409, "This pledge was stopped. Open a new one to start again.");
  const last = await lastDay(env.DB), month = nextDay(last.date).slice(0, 7), work = [], set = (sql, ...v) => work.push(env.DB.prepare(sql).bind(...v));
  const billed = "COALESCE((SELECT SUM(sen) FROM ledger WHERE pledge = ?1 AND kind = 'bill' AND date >= ?2 AND date <= ?2 || '-31'), 0)";
  if ("limit_sen" in b) {      // lower counts now, higher counts from next month, and never below what is already billed
    const limit = limitOf(b); set("UPDATE pledge SET limit_sen = ? WHERE id = ?", limit, p.id);
    set(`UPDATE term SET expected_sen = expected_sen * MIN(limit_sen, MAX(?3, ${billed})) / limit_sen, limit_sen = MIN(limit_sen, MAX(?3, ${billed})) WHERE pledge = ?1 AND month = ?2`, p.id, month, limit);
  }
  if ("method" in b) set("UPDATE pledge SET method = ? WHERE id = ?", methodOf(b), p.id);
  if ("status" in b) {
    if (!["on", "paused", "stopped"].includes(b.status)) throw new Refuse(400, "A pledge can be on, paused or stopped.");
    if (b.status === "on" && await env.DB.prepare("SELECT 1 FROM payment WHERE pledge = ? AND status = 'failed'").bind(p.id).first()) throw new Refuse(409, "The last payment failed. Fix that first and the pledge starts again.");
    set("UPDATE pledge SET status = ? WHERE id = ?", b.status, p.id);
    // Rescuers are promised a share of what is expected, so a pledge that stops may not keep counting.
    const left = daysIn(month) - +nextDay(last.date).slice(8) + 1;
    if (b.status !== "on") set(`UPDATE term SET expected_sen = MIN(expected_sen, ${billed}) WHERE pledge = ?1 AND month = ?2`, p.id, month);
    else set(`UPDATE term SET expected_sen = MIN(limit_sen, ${billed} + CAST(limit_sen * (SELECT expected FROM price WHERE city = ?3 AND month = ?2) * ?4 / ?5 AS INTEGER)) WHERE pledge = ?1 AND month = ?2`, p.id, month, p.city, left, daysIn(month));
  }
  if (!work.length) throw new Refuse(400, "Nothing to change."); await env.DB.batch(work);
  return show(env, await env.DB.prepare("SELECT * FROM pledge WHERE id = ?").bind(p.id).first());
}

/** Everything one donor sees. */
async function show(env, p) {
  const last = await lastDay(env.DB), q = (sql, ...v) => env.DB.prepare(sql).bind(...v), open = nextDay(last.date).slice(0, 7), seen = last.date.slice(0, 7);
  const [days, terms, payments, months, cards, shares] = (await env.DB.batch([
    q(`SELECT w.date, w.rain_mm, w.tmax_c, w.verdict, COALESCE(SUM(l.sen) FILTER (WHERE l.kind = 'bill'), 0) AS sen, COALESCE(SUM(l.sen) FILTER (WHERE l.kind = 'match'), 0) AS match_sen
      FROM weather w LEFT JOIN ledger l ON l.pledge = ?1 AND l.date = w.date AND l.kind IN ('bill','match') WHERE w.city = ?2 AND w.date >= ?3 GROUP BY w.date ORDER BY w.date`, p.id, p.city, p.starts_on > seen ? p.starts_on : seen),
    q("SELECT month, limit_sen, rate_sen FROM term WHERE pledge = ? ORDER BY month", p.id), q("SELECT month, sen, fee_sen, status, tried_on FROM payment WHERE pledge = ? ORDER BY month", p.id),
    q("SELECT * FROM month WHERE month IN (SELECT month FROM payment WHERE pledge = ?)", p.id), q("SELECT * FROM price WHERE city = ? AND month >= ? ORDER BY month", p.city, seen),
    q("SELECT substr(l.date, 1, 7) AS month, a.name, a.kind, a.need, l.sen FROM ledger l JOIN animal a ON l.dst = 'animal:' || a.id WHERE l.kind = 'animal' AND substr(l.date, 1, 7) IN (SELECT month FROM payment WHERE pledge = ?) ORDER BY l.sen DESC", p.id)])).map(r => r.results);
  const start = p.starts_on.slice(0, 7), next = cards.find(c => c.month === (start > open ? start : open));
  return {
    pledge: { id: p.id, city: p.city, limit_sen: p.limit_sen, method: p.method, status: p.status, created_on: p.created_on, starts_on: p.starts_on },
    complete_to: last.date, today: today(env), days, terms, payments,
    next: next ? { month: next.month, rate_sen: terms.find(t => t.month === next.month)?.rate_sen ?? priceOf(p.limit_sen, next.days_to_limit), hot_c: next.hot_c, p10: next.p10, p90: next.p90 } : null,   // null: next month has no price until this month ends
    months: months.map(m => ({ ...m, animals: shares.filter(s => s.month === m.month).map(({ month, ...a }) => a) })),
  };
}

/** The public totals. Nothing here points at a person. */
async function book(env) {
  const last = await lastDay(env.DB), month = nextDay(last.date).slice(0, 7), q = (sql, ...v) => env.DB.prepare(sql).bind(...v);
  const [people, accounts, now, months, animals, opened] = (await env.DB.batch([
    q("SELECT SUM(1 - test) AS people, SUM(test) AS testers FROM pledge WHERE status <> 'stopped'"),
    q("SELECT name, SUM(sen) AS sen FROM (SELECT CASE WHEN dst LIKE 'donor:%' THEN 'donors' ELSE dst END AS name, sen FROM ledger UNION ALL SELECT CASE WHEN src LIKE 'donor:%' THEN 'donors' ELSE src END, -sen FROM ledger) GROUP BY name"),
    q("SELECT COALESCE(SUM(sen) FILTER (WHERE kind = 'bill'), 0) AS pledged, COALESCE(SUM(sen) FILTER (WHERE kind = 'match'), 0) AS matched FROM ledger WHERE date >= ?", month),
    q("SELECT * FROM month ORDER BY month DESC LIMIT 12"), q("SELECT id, name, kind, need, cost_sen, have_sen FROM animal ORDER BY rowid"), q("SELECT MIN(date) AS date FROM day")])).map(r => r.results);
  return { complete_to: last.date, opened_on: opened[0].date, seal: last.seal, ...people[0], accounts: Object.fromEntries(accounts.map(a => [a.name, a.sen])), month: { month, ...now[0] }, months, animals };
}

/** Every line of one month with its daily seals, so anyone can check them without trusting us. */
async function record(env, month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Refuse(400, "Ask for a month, such as 2027-01.");
  // The database writes the long part as text, so a month with many donors stays inside the free plan's computing time.
  const [days, before] = (await env.DB.batch([env.DB.prepare(`SELECT date, weather_seal, seal, (SELECT json_group_array(json_object('ref', ref, 'kind', kind, 'src', src, 'dst', dst, 'sen', sen)) FROM (SELECT * FROM ledger l WHERE l.date = day.date ORDER BY ref)) AS lines
      FROM day WHERE substr(date, 1, 7) = ? AND seal IS NOT NULL ORDER BY date`).bind(month), env.DB.prepare("SELECT seal FROM day WHERE date < ? ORDER BY date DESC LIMIT 1").bind(month)])).map(r => r.results);
  return `{"month":"${month}","previous":"${before[0]?.seal ?? ""}","days":[${days.map(d => `{"date":"${d.date}","weather_seal":"${d.weather_seal}","seal":"${d.seal}","lines":${d.lines}}`).join(",")}]}`;
}
const seals = async (env, after) => (await env.DB.prepare("SELECT date, lines, seal FROM day WHERE seal IS NOT NULL AND date > ? ORDER BY date LIMIT 100").bind(after).all()).results;
