// The tables, and the rules the database enforces by itself. Amounts are whole sen (RM1 = 100 sen).
// Every movement of money is one ledger line: `sen` leaves `src` and arrives in `dst`.
// The database keeps each account's balance as the lines come in, because adding up the whole ledger on every visit would use up the free plan.

export const TABLES = [
  `CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE weather (date TEXT, city TEXT, rain_mm REAL NOT NULL, tmax_c REAL NOT NULL, verdict TEXT NOT NULL CHECK (verdict IN ('S','R','H','-')), PRIMARY KEY (date, city))`,
  `CREATE TABLE price (month TEXT, city TEXT, hot_c REAL NOT NULL, days_to_limit REAL NOT NULL, expected REAL NOT NULL, p10 INTEGER, p50 INTEGER, p90 INTEGER, PRIMARY KEY (month, city))`,
  // No name, no email, no card. `key_hash` is a fingerprint of the secret in the donor's private link.
  `CREATE TABLE pledge (id TEXT PRIMARY KEY, key_hash TEXT, city TEXT NOT NULL, limit_sen INTEGER NOT NULL CHECK (limit_sen BETWEEN 1000 AND 20000), method TEXT NOT NULL CHECK (method IN ('works','fails')),
     status TEXT NOT NULL DEFAULT 'on' CHECK (status IN ('on','paused','payment','stopped')), created_on TEXT NOT NULL, starts_on TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0)`,
  // What a donor agreed to for one month. The day price is fixed when the month's first day is billed.
  `CREATE TABLE term (pledge TEXT, month TEXT, limit_sen INTEGER NOT NULL, rate_sen INTEGER NOT NULL, expected_sen INTEGER NOT NULL, PRIMARY KEY (pledge, month))`,
  `CREATE TABLE ledger (ref TEXT PRIMARY KEY, date TEXT NOT NULL, kind TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, sen INTEGER NOT NULL CHECK (sen > 0), pledge TEXT)`,
  `CREATE INDEX ledger_date ON ledger (date)`, `CREATE INDEX ledger_pledge ON ledger (pledge, kind, date, sen)`,
  `CREATE TABLE account (name TEXT PRIMARY KEY, sen INTEGER NOT NULL)`,
  `CREATE TABLE payment (pledge TEXT, month TEXT, sen INTEGER NOT NULL, fee_sen INTEGER NOT NULL, status TEXT NOT NULL CHECK (status IN ('paid','failed')), tried_on TEXT NOT NULL, PRIMARY KEY (pledge, month))`,
  `CREATE TABLE animal (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, need TEXT NOT NULL, cost_sen INTEGER NOT NULL, have_sen INTEGER NOT NULL)`,
  `CREATE TABLE month (month TEXT PRIMARY KEY, pledged INTEGER, cleared INTEGER, failed INTEGER, fees INTEGER, matched INTEGER, promised INTEGER, paid INTEGER, to_reserve INTEGER)`,
  // One row per finished day. `seal` fingerprints the day's lines together with the seal before it.
  `CREATE TABLE day (date TEXT PRIMARY KEY, weather_seal TEXT NOT NULL, lines INTEGER, billed INTEGER, matched INTEGER, seal TEXT)`,
];

const stop = (name, when, message) => `CREATE TRIGGER ${name} BEFORE ${when} BEGIN SELECT RAISE(ABORT, '${message}'); END`;
const balance = account => `COALESCE((SELECT sen FROM account WHERE name = ${account}), 0)`;
const add = (side, sen) => `INSERT INTO account VALUES (CASE WHEN ${side} LIKE 'donor:%' THEN 'donors' ELSE ${side} END, ${sen}) ON CONFLICT (name) DO UPDATE SET sen = sen + excluded.sen;`;
export const RULES = [
  stop("ledger_keep", "UPDATE ON ledger", "a ledger line can never be changed"),
  stop("ledger_stay", "DELETE ON ledger", "a ledger line can never be deleted"),
  stop("day_keep", "UPDATE ON day WHEN OLD.seal IS NOT NULL", "a sealed day can never be changed"),
  stop("day_stay", "DELETE ON day", "a day can never be deleted"),
  stop("ledger_sealed", "INSERT ON ledger WHEN EXISTS (SELECT 1 FROM day WHERE date >= NEW.date AND seal IS NOT NULL)", "that day is already sealed"),
  // The job checks the limit too. This is the second lock.
  stop("ledger_limit", `INSERT ON ledger WHEN NEW.kind = 'bill' AND NEW.sen + COALESCE((SELECT SUM(sen) FROM ledger WHERE pledge = NEW.pledge AND kind = 'bill' AND date >= substr(NEW.date, 1, 7) AND date <= NEW.date), 0)
     > COALESCE((SELECT limit_sen FROM term WHERE pledge = NEW.pledge AND month = substr(NEW.date, 1, 7)), 0)`, "a bill can never pass the donor''s limit"),
  stop("ledger_funds", `INSERT ON ledger WHEN NEW.src IN ('bank','pot','held','reserve','owed','unpaid') AND ${balance("NEW.src")} < NEW.sen`, "that account does not hold enough"),
  `CREATE TRIGGER ledger_add AFTER INSERT ON ledger BEGIN ${add("NEW.dst", "NEW.sen")} ${add("NEW.src", "-NEW.sen")} END`,
];
export const BALANCE = balance;
