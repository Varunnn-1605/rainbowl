// Two ways to reach the pledge service, with the same questions and answers.
// connect(): the real one, shared by everyone. practice(): the same code, running in this browser on a past month.
const say = async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error || "That didn't work."); return b; };

const reach = (...a) => fetch(...a).catch(() => { throw new Error("The service didn't answer. Check your connection and try again."); });

export async function connect() {
  try {
    const { api } = await (await fetch("service.json", { cache: "no-cache" })).json(); if (!api) return null;
    const ask = async (method, path, body, key) => say(await reach(`${api}/v1/${path}`, { method, cache: "no-store", signal: AbortSignal.timeout(9000), headers: { ...(body && { "content-type": "application/json" }), ...(key && { authorization: "Bearer " + key }) }, body: body && JSON.stringify(body) }));
    await ask("GET", "book"); return { live: true, ask };
  } catch (e) { console.warn("the shared service can't be reached, so the page uses the practice copy", e); return null; }
}

let parts;
/** Load SQLite and the service's own code. Only visitors who use the practice copy download this. */
const load = () => parts ??= (async () => {
  const script = new Promise((ok, no) => document.head.append(Object.assign(document.createElement("script"), { src: "js/vendor/sql.js", onload: ok, onerror: () => no(new Error("sql.js didn't load")) })));
  const [app, source, local, { wasm }] = await Promise.all([import("../service/src/app.js"), import("../service/src/source.js"), import("../service/src/local-db.js"), fetch("js/vendor/sql.json").then(r => r.json()), script]);
  return { app, source, local, SQL: await window.initSqlJs({ wasmBinary: Uint8Array.from(atob(wasm), c => c.charCodeAt(0)) }) };
})().catch(e => { parts = null; throw e; });

/** A private book that opens the evening before `month`. It only moves on when it is told to. */
export async function practice(data, month) {
  const { app, source, local, SQL } = await load(), { nextDay, daysIn, pastWeather } = source, first = Object.values(data.days)[0], end = nextDay(first.start, first.verdict.length - 1);
  let upto = nextDay(month + "-01", -1), until = "", weather = null;
  const need = async date => { if (date <= until) return; let m = date.slice(0, 7); for (let i = 0; i < 2; i++) m = nextDay(`${m}-${daysIn(m)}`).slice(0, 7); const to = [`${m}-${daysIn(m)}`, end].sort()[0]; weather = await pastWeather(data.days, data.prices, start, to); until = to; }, start = upto;
  await need(nextDay(upto));
  const env = { DB: local.localDb(SQL), maxDays: 40, now: () => new Date(upto + "T10:00:00Z"), source: async () => ({ ...weather, data_to: upto, log: weather.log.filter(l => l[0] <= upto) }) };
  await app.run(env);
  return {
    live: false, get upto() { return upto; }, get done() { return upto >= end; },
    ask: async (method, path, body, key) => say(await app.handle(new Request("https://practice/v1/" + path, { method, headers: key ? { authorization: "Bearer " + key } : {}, body: body && JSON.stringify(body) }), env)),
    async next() { if (upto >= end) return false; await need(nextDay(upto)); upto = nextDay(upto); await app.run(env); return true; },
  };
}
