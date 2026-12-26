// Fingerprints. Change one letter of the text and the whole fingerprint changes.
export async function sha256(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

/** A day's seal covers its lines, the weather it was billed on, and the seal of the day before. */
export const lineText = l => `${l.ref}|${l.kind}|${l.src}|${l.dst}|${l.sen}`;
export const daySeal = (previous, day, lines) => sha256([previous, day.date, day.weather_seal, ...lines.map(lineText)].join("\n"));

/** Work every seal out again from the lines, each on top of the one before. A change shows from its day to the end. */
export async function workOut(days, previous) { const out = []; for (const d of days) out.push(previous = await daySeal(previous, d, d.lines)); return out; }
/** The first date whose seal doesn't fit, or null if all do. */
export async function firstBroken(days, previous) { const seals = await workOut(days, previous), i = days.findIndex((d, k) => d.seal !== seals[k]); return i < 0 ? null : days[i].date; }
