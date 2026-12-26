// Simulated payments. No real money moves and no card details are asked for.
// A real provider would replace `outcome` and report back later. Nothing else in the service would change.
export const METHODS = ["works", "fails"];
export const outcome = method => method === "works" ? "paid" : "failed";

/** An example card fee: 1.4% plus RM1, and never more than the bill itself. */
export const feeOf = sen => Math.min(sen, Math.floor((sen * 14 + 500) / 1000) + 100);
export const FEE_SQL = sen => `MIN(${sen}, (${sen} * 14 + 500) / 1000 + 100)`;       // the same sum, for the database
