// Cloudflare's way in: web requests, and a clock that wakes the service every hour to look for a new day of weather.
import { handle, run } from "./app.js";

const wire = env => ({ ...env, now: () => new Date(), source: async () => {
  const r = await fetch(env.WEATHER_LOG, { cf: { cacheTtl: 60 } }); if (!r.ok) throw new Error(`the weather log answered ${r.status}`); return r.json(); } });

export default {
  fetch: (request, env) => handle(request, wire(env)),
  async scheduled(_event, env) { console.log(JSON.stringify(await run(wire(env)))); },
};
