# The pledge service

Sign-up, simulated payments and the permanent record. It runs on Cloudflare's free plan (a Worker and a D1 database). The same code also runs inside the visitor's browser as a practice copy, so `pledge.html` works even when the service is offline.

No real money moves. Nobody is asked for a name, an email or a card.

## How the code flows

```mermaid
flowchart TD
  J[Nightly job on GitHub] -->|latest.json: sealed weather and prices| S[source.js: check every line]
  P[pledge.html] -->|make, change, pay again| A[app.js: who may ask what]
  C[Cloudflare's clock, every hour] --> R[run: is there a new day?]
  R --> S
  S --> B[book.js: bill the day, match storms, close the month]
  A --> D[(database)]
  B --> D
  B --> E[seal.js: seal the day]
  E --> D
  D -->|a donor's page, the totals, the record| P
  D -->|new seals| G[record.py: outside copy on GitHub]
```

| File | Job |
|---|---|
| `src/schema.js` | The tables, and the rules the database enforces by itself |
| `src/source.js` | Reads the public weather log and checks each line before it is used |
| `src/book.js` | All the money: bill a day, match a storm, close a month, seal the page |
| `src/pay.js` | The simulated payment and its example fee. A real provider would replace this file |
| `src/seal.js` | Works out seals and checks them |
| `src/app.js` | The requests: who may ask what, and what comes back |
| `src/worker.js` | Cloudflare's way in |
| `src/local-db.js` | SQLite dressed up as Cloudflare's database, for the browser and the tests |

The rules shared with the Replay page (`priceOf`, `dispatch`, the 95% promise) come from `js/rules.js`. There is one copy of them.

## One pledge, step by step

Kuala Lumpur, November 2026, with a RM20 limit:

1. **Make it.** The page sends a city, a limit and a pretend payment method. The service answers with a pledge number and a secret key. It keeps only a fingerprint of the key. The private link is the number plus the key.
2. **It starts tomorrow**, so nobody pays for weather that has already happened.
3. **The price is fixed** when the month's first day is billed: RM0.77 for each weather day.
4. **Each new day**, the service checks the weather log, then bills every pledge in a city where it rained or was hot. On storm days the sponsor's money for that pledge is set aside.
5. **Month end.** 20 weather days came to RM15.40. The payment goes through, and RM1.22 goes on the card fee. The RM3.85 the sponsor set aside is released.
6. **Rescuers are paid** what they were promised, emptiest bowl first. The reserve takes or fills the difference.
7. **The day is sealed.** The seal covers every line of the day, the weather it was billed on, and the seal of the day before.

If the payment fails, the sponsor's money goes back to the pot, the reserve covers the gap, and the pledge waits. When the donor pays, the reserve gets its money back.

## The ledger

Every movement is one line: an amount leaves one account and arrives in another. The database adds each line to both balances itself, so no code can change a balance without a line. The tests add up every line and check that both give the same balances.

| Line | From | To |
|---|---|---|
| Weather day | the donor | promised |
| Sponsor doubles it | sponsor's pot | set aside |
| Payment | promised | bank |
| Payment failed | promised | unpaid |
| Card fee | bank | card fees |
| Sponsor's money released, or returned | set aside | bank, or the pot |
| To an animal | bank | that animal |
| Reserve | bank | reserve, or the other way |

After each month closes, `promised`, `bank` and `set aside` are all exactly zero.

## What keeps it honest

- **Nobody can send in weather.** The service fetches the log itself, checks its seals, and judges each reading again. Anyone may call `POST /v1/run`. It can only ever add the next real day.
- **The limit is locked twice**, in the billing and in the database.
- **No account can be overdrawn**, and no line can be changed or deleted. The database refuses.
- **Running twice, late, or twice at once changes nothing.** Each line has a unique name, such as `bill:4ej6cu:2027-01-14`.
- **A run that dies halfway** is finished by the next one, including a month end.
- **Rewriting the past shows.** Changing one sen changes that day's seal and every later one. `job/record.py` copies the seals to `data/record.csv` on GitHub each night, so an old seal can't be swapped quietly.

The seals show that a record was changed. They can't prove that the first entry was right.

## Requests

| Request | What it does |
|---|---|
| `POST /v1/pledges` | Make a pledge: `{"city","limit_sen","method"}` |
| `GET /v1/pledges/:id` | One donor's page. Needs the key |
| `PATCH /v1/pledges/:id` | Change the limit, the payment method, or pause, start again, stop |
| `POST /v1/pledges/:id/pay` | Pay a bill that failed |
| `GET /v1/book` | Public totals |
| `GET /v1/record/2027-01` | Every line of a month, with its seals |
| `GET /v1/seals?after=2027-01-14` | Seals only |
| `POST /v1/run` | Look for a new day |

A lower limit counts straight away. A higher one starts next month. Changes are limited to 20 a minute from one address.

## Test it

```bash
cd service
npm install
npm test                 # 14 tests on real past weather
npx wrangler dev         # the whole thing on your computer, at http://localhost:8787
```

The tests check, among other things, that bills equal the Replay page's bills for 6 cities, 5 limits and 6 months, that 14 months in a row balance to zero, and that one month worked out by separate code gives the same payouts.

## Where it runs

It has been online since 27 December 2026 at `https://rainbowl.varunnn-1605.workers.dev`, on Cloudflare's free plan. Try `/v1/book`. `service.json` tells the page where to find it. Set it back to `{ "api": null }` and the page uses the practice copy.

The first run opened the book with 60 test pledges, a RM600 sponsor's pot and a RM300 reserve, all pretend.

To send a change: run the tests, then `npx wrangler deploy` in this folder, signed in to the Cloudflare account. The record stays, because the database is separate from the code.

## Known limits

- The free plan allows 5 million database rows read a day, 100,000 written, and 10 ms of computing per request. After four simulated months with 100 pledges, a visit to the shared totals read 155 rows, one donor's page 365, and a month end about 28,000 with 2,700 written. On a test machine a day took under 2 ms of computing with 1,500 pledges, and a month end under 10 ms.
- Donors who lose their private link can't get back in. There is no account to recover.
- The card fee is an example: 1.4% plus RM1. It weighs heavily on a pledge that starts late in a month.
- One group of six example animals stands in for all rescuers.
