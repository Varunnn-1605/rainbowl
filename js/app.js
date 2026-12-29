// The page: reads the controls, asks replay.js for the month, and shows one day of it.
// The money comes only from rules.js and replay.js. The 3D pictures in look/ are told what to show.
import { PAYS } from "./rules.js";
import { playMonth, historyOf, daysIn } from "./replay.js";
import { estimate, costOf, paidBy, beads, FOOD, MONTH } from "./care.js";

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const rm = (sen, digits = sen % 100 && Math.abs(sen) < 1e5 ? 2 : 0) => (sen < 0 ? "−" : "") + "RM" + (Math.abs(sen) / 100).toLocaleString("en-MY", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = sen => rm(Math.round(sen / 100) * 100, 0);
const pct = share => Math.round(share * 100) + "%";
const dateOf = (month, day) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1, day));
const say = (date, options) => date.toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
const monthName = month => say(dateOf(month, 1), { month: "long", year: "numeric" });
const mm = r => (r < 20 && r >= 19.5) || (r < 10 && r >= 9.5) ? r.toFixed(1) : r.toFixed(0);        // never round up to the next kind of day
const slug = text => text.toLowerCase().replaceAll(" ", "-");
const move = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
const still = matchMedia("(prefers-reduced-motion:reduce)");

const START = {
  city: "Kuala Lumpur", month: "2024-04", trigger: "both", limit: 2000, donors: 100, pot: 50000,
  // Invented listings, in the dataset's own codes. The food part of `cost` is filled in by care.js.
  animals: [
    { name: "Kopi", kind: "dog", need: "Food", vet: 0, have: 12000, facts: { Type: 1, Breed1: 307, Age: 30, Gender: 1, Sterilized: 1, PhotoAmt: 2 } },
    { name: "Santan", kind: "cat", need: "Food and sterilizing", vet: 18000, have: 2400, facts: { Type: 2, Breed1: 266, Age: 2, Gender: 2, Vaccinated: 2, PhotoAmt: 4 } },
    { name: "Roti", kind: "dog", need: "Food and skin treatment", vet: 40000, have: 12000, facts: { Type: 1, Breed1: 307, Age: 14, Gender: 2, PhotoAmt: 1 } },
    { name: "Kaya", kind: "cat", need: "Food", vet: 0, have: 7000, facts: { Type: 2, Breed1: 266, Age: 9, Gender: 1, Sterilized: 1, PhotoAmt: 3 } },
    { name: "Kicap", kind: "cat", need: "Food and surgery", vet: 160000, have: 20000, facts: { Type: 2, Breed1: 266, Age: 24, Gender: 1, Vaccinated: 3, Health: 2, PhotoAmt: 1 } },
    { name: "Onde", kind: "dog", need: "Food and sterilizing", vet: 25000, have: 19000, facts: { Type: 1, Breed1: 307, Age: 4, Gender: 2, Vaccinated: 2, PhotoAmt: 5 } },
  ],
};
for (const a of START.animals) a.facts = { Breed2: 0, Fee: 0, State: 41326, VideoAmt: 0, named: 1, words: 45, Health: 1, Quantity: 1, MaturitySize: 2, Vaccinated: 1, Dewormed: 1, Sterilized: 2, ...a.facts };
const SKY = { S: "storm", R: "rain", H: "hot", "-": "calm" };
const KEY = "rainbowl-replay-2";

let data, s = structuredClone(START), play = null, at = 0, before = -1, timer = 0, view = "both", met = -1, model, caring = 0;
const look = { stage: null, gauges: null, river: null, jars: null, sempoa: null, field: null };   // the 3D pictures, once they have loaded

/* ---------- remember settings in this browser, and share a month by link ---------- */
function remember() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: nothing to do */ } }
function recall() {
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (old && data.prices[old.city]?.[old.month] && PAYS[old.trigger] && old.animals?.length === START.animals.length && old.animals.every(a => a.facts) && [old.limit, old.donors, old.pot].every(Number.isFinite)) s = { ...s, ...old };
  } catch { /* unreadable: start fresh */ }
}
function readLink() {
  const [place, extra] = location.hash.slice(1).split("?"), city = Object.keys(data.prices).find(c => place.startsWith(slug(c) + "-")), month = city && place.slice(slug(city).length + 1);
  if (!city || !data.prices[city][month]) return false;
  const q = new URLSearchParams(extra || ""), num = (key, lo, hi, step, times) => { const n = +q.get(key); return q.has(key) && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n / step) * step * times : null; };
  const next = { city, month, trigger: PAYS[q.get("for")] ? q.get("for") : s.trigger, limit: num("limit", 5, 200, 5, 100) ?? s.limit, donors: num("donors", 10, 1000, 10, 1) ?? s.donors, pot: num("pot", 0, 5000, 100, 100) ?? s.pot };
  if (Object.keys(next).every(k => next[k] === s[k])) return false;
  Object.assign(s, next); return true;
}
function writeLink() { const hash = `#${slug(s.city)}-${s.month}`; if (location.hash !== hash) history.replaceState(null, "", hash); }
async function invite() {
  const url = `${location.origin}${location.pathname}#${slug(s.city)}-${s.month}?limit=${s.limit / 100}&donors=${s.donors}&pot=${s.pot / 100}&for=${s.trigger}`, text = `${monthName(s.month)} in ${s.city}: see what the weather would have raised.`;
  try { if (navigator.share && matchMedia("(pointer:coarse)").matches) { await navigator.share({ title: "RainBowl replay", text, url }); return; } await navigator.clipboard.writeText(url); $("invited").textContent = "Link copied. It opens this month with these settings."; }
  catch (e) { if (e.name !== "AbortError") $("invited").replaceChildren("Copy this link: ", el("a", { href: url, textContent: url })); }
}

/* ---------- one step of work: settings changed, or the day changed ---------- */
function rebuild() {                       // settings changed: work out the whole month again
  play = playMonth(data, s); before = -1;
  at = Math.min(at, lastStep());
  remember(); showControls(); showStrip(); showHistory(); show();
}
const lastStep = () => play.frames.length - 1 + (play.complete ? 1 : 0);   // one extra step for month end
const atEnd = () => at > play.frames.length - 1;

function show() {                          // the day changed: show one frame
  const f = play.frames[Math.min(at, play.frames.length - 1)], end = atEnd() ? play.end : null, stepped = at === before + 1 && before >= 0;
  showWords(f, end); showBill(f, stepped); showBowls(f, end, stepped); showForecast(f); showMoney(f, end, stepped); showLedger(f, end);
  const sky = end ? "end" : !f.day ? "calm" : SKY[f.verdict];
  $("stage").dataset.sky = sky; look.stage?.weather(sky, f.rain || 0); look.gauges?.day(at); look.river?.show(f.count, play.forecast, sky === "rain" || sky === "storm");
  $("day").value = at; $("day").setAttribute("aria-valuetext", `${$("date").textContent}. ${$("verdict").textContent}`);
  [...$("ticks").children].forEach(t => t.classList.toggle("on", +t.dataset.day === at)); before = at;
}

/* ---------- playing ---------- */
function setPlaying(on) {
  clearTimeout(timer); timer = 0; $("now").setAttribute("aria-live", on ? "off" : "polite");
  if (on) { if (at >= lastStep()) { at = 0; before = -1; show(); } timer = setTimeout(tick, 420); }
  $("play-word").textContent = on ? "Pause" : at >= lastStep() ? "Again" : "Play";
  $("play-icon").setAttribute("d", on ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4v16l13-8z");
}
function tick() { at++; show(); at >= lastStep() ? setPlaying(false) : timer = setTimeout(tick, +$("speed").value); }
function open(city, month) { s.city = city; s.month = month; at = 0; writeLink(); look.stage?.setCity(slug(city)); meet(-1); rebuild(); setPlaying(true); }

/* ---------- what each part of the page shows ---------- */
function showWords(f, end) {
  const { forecast: c, price } = play; let date, head, text;
  if (end) {
    date = say(dateOf(s.month, daysIn(s.month)), { day: "numeric", month: "long", year: "numeric" }); head = "Month end";
    text = `Rescuers were promised ${whole(end.promised)} and get all of it. ` + (end.toReserve >= 0 ? `The other ${whole(end.toReserve)} goes into the reserve.` : `Pledges fell short, so the reserve adds ${whole(-end.toReserve)}.`);
  } else if (!f.day) {
    date = "Before the month starts"; head = monthName(s.month);
    text = `The model expects ${c.p10} to ${c.p90} weather days, so each one costs ${rm(price, 2)}. Press play to see what came.`;
  } else {
    date = say(dateOf(s.month, f.day), { weekday: "short", day: "numeric", month: "long", year: "numeric" });
    head = { S: `Storm day, ${mm(f.rain)} mm`, R: `Rain day, ${mm(f.rain)} mm`, H: `Hot day, ${f.tmax.toFixed(1)} °C`, "-": "Quiet day" }[f.verdict];
    if (f.charge) text = `${rm(f.charge, 2)} goes on each bill.` + (f.match ? ` The sponsor ${f.match === f.today ? "doubles it" : "adds the last of the pot"}.` : f.verdict === "S" && s.pot ? " The sponsor's pot is empty." : "");
    else if (!PAYS[s.trigger].has(f.verdict)) text = f.verdict === "H" ? "This pledge only counts rain, so nothing is billed." : `${f.rain.toFixed(1)} mm of rain and ${f.tmax.toFixed(1)} °C. Nothing is billed.`;
    else text = "The limit is already reached, so nothing more is billed.";
    if (!play.complete && at === play.frames.length - 1) text += " The rest of this month hasn't happened yet.";
  }
  $("date").textContent = date; $("verdict").textContent = head; $("effect").textContent = text;
}

function showBill(f, stepped) {
  const WORD = { S: "Storm", R: "Rain", H: "Heat" }, charges = play.frames.slice(1, f.day + 1).filter(d => d.charge > 0).slice(-5);
  const lines = charges.map((d, i) => el("li", { className: stepped && !atEnd() && i === charges.length - 1 && d.day === f.day ? "new" : "" }, el("span", { textContent: say(dateOf(s.month, d.day), { day: "numeric", month: "short" }) }), el("span", { textContent: `${WORD[d.verdict]}, ${d.verdict === "H" ? d.tmax.toFixed(0) + " °C" : mm(d.rain) + " mm"}` }), el("span", { textContent: (d.charge / 100).toFixed(2) })));
  $("lines").replaceChildren(...lines.length ? lines : [el("li", { className: "none", textContent: "Nothing billed yet." })]);
  $("billed").textContent = rm(f.billed, 2); $("limit-of").textContent = `of ${rm(s.limit)}`; $("bill-bar").style.width = pct(f.billed / s.limit);
  $("bill-note").textContent = f.billed >= s.limit ? "Limit reached, no more charges." : `${rm(play.price, 2)} per weather day.`;
}

const fullness = (a, got) => a.cost ? Math.min(1, (a.have + got) / a.cost) : 1;
function showBowls(f, end, stepped) {
  const gets = (end || f).gets, levels = s.animals.map((a, i) => fullness(a, gets[i])); look.stage?.levels(levels, !stepped);
  [...$("bowls").children].forEach((li, i) => { const b = li.firstChild; b.lastChild.textContent = pct(levels[i]) + " full"; b.setAttribute("aria-label", `${s.animals[i].name}, ${s.animals[i].kind}, bowl ${pct(levels[i])} full. Meet ${s.animals[i].name}`); });
  if (met >= 0) { const a = s.animals[met], got = gets[met]; $("meet-name").textContent = a.name; $("meet-need").textContent = `${a.need}: ${rm(a.cost)}`; $("meet-had").style.width = pct(a.cost ? a.have / a.cost : 1); $("meet-got").style.width = pct(a.cost ? got / a.cost : 0);
    const gap = a.cost - a.have - got; $("meet-money").textContent = `${a.name} already had ${rm(a.have)}. The weather has added ${whole(got)}${gap > 50 ? `, so ${whole(gap)} is still missing` : ", so the bowl is full"}.`; }
}
function meet(i) { if (i === met && i >= 0) i = -1; met = i; look.stage?.focus(i); $("meet").hidden = i < 0; $("stage").classList.toggle("meeting", i >= 0); if (i >= 0) { const f = play.frames[Math.min(at, play.frames.length - 1)]; showBowls(f, atEnd() ? play.end : null, true); } }

function showForecast(f) {
  const { p10, p90 } = play.forecast, n = f.count, over = at >= play.frames.length - 1 && play.complete;
  $("forecast-title").textContent = over ? `The model expected ${p10} to ${p90} weather days. ${n} came${n < p10 ? ", fewer than it allowed for" : n > p90 ? ", more than it allowed for" : ""}.` : `${n} weather day${n === 1 ? "" : "s"} so far. The model expected ${p10} to ${p90} by month end.`;
}

function showMoney(f, end, stepped) {
  const promised = Math.round(.95 * play.forecast.expected * s.limit * s.donors), raised = f.pledged + f.matched, cap = Math.max(s.limit * s.donors, raised, promised, end ? end.paid : 0, s.pot) * 1.04;
  $("money-title").textContent = end ? `${whole(end.paid)} reaches the animals this month` : `${whole(raised)} raised so far from ${s.donors.toLocaleString("en-MY")} donors${s.pot ? " and a sponsor" : ""}`;
  const left = (end || f).left;
  $("money-text").textContent = (left > 0 ? `Every bowl is full, so ${whole(left)} waits for the next animals. ` : "") + (end ? (end.toReserve >= 0 ? `The month raised more than was promised, so ${whole(end.toReserve)} goes into the reserve.` : `The month fell short of the promise, so the reserve puts in ${whole(-end.toReserve)}.`) : `On storm days the sponsor's silver coins join the donors' gold ones. At month end the animals get what was promised, plus every silver coin.`);
  const was = before >= 0 ? play.frames[Math.min(before, play.frames.length - 1)] : null, moved = stepped && was ? { pledged: !end && f.pledged > was.pledged, matched: !end && f.matched > was.matched, end: end ? (end.toReserve >= 0 ? 1 : -1) : 0 } : null;
  const START_RESERVE = .34; look.jars?.show({ pot: f.pot / cap, month: end ? 0 : raised / cap, animals: end ? end.paid / cap : 0, reserve: START_RESERVE + (end ? end.toReserve / cap : 0), promise: promised / cap, sponsorShare: raised ? f.matched / raised : 0, donors: s.donors, moved });
  const text = [["Storm sponsor", s.pot ? `${whole(f.pot)} left` : "No sponsor"], ["This month", end ? "Shared out" : whole(raised)], ["For the animals", end ? whole(end.paid) : "Paid at month end"], ["Reserve", end ? (end.toReserve >= 0 ? "+" : "") + whole(end.toReserve) : "Covers any gap"]];
  [...$("jar-labels").children].slice(0, 4).forEach((d, i) => { d.firstChild.textContent = text[i][1]; d.lastChild.textContent = text[i][0]; }); $("jar-labels").lastChild.textContent = `Promised ${whole(promised)}`;
}

function showLedger(f) {
  const rows = play.frames.slice(1, f.day + 1).filter(d => d.charge > 0).reverse().map(d => el("tr", {},
    el("td", { textContent: say(dateOf(s.month, d.day), { day: "numeric", month: "short" }) }),
    el("td", {}, el("span", { className: "dot " + d.verdict }), d.verdict === "H" ? `${d.tmax.toFixed(1)} °C` : `${d.rain.toFixed(1)} mm`),
    ...[rm(d.charge, 2), rm(d.today), d.match ? rm(d.match) : "none"].map(t => el("td", { textContent: t }))));
  if (!rows.length) rows.push(el("tr", {}, el("td", { colSpan: 5, textContent: "No charges yet. Press play or pick a later day." })));
  $("entries").replaceChildren(...rows);
}

function showStrip() {
  const n = daysIn(s.month); $("day").max = lastStep(); look.gauges?.month(play.frames.slice(1), n);
  $("ticks").replaceChildren(...Array.from({ length: n }, (_, i) => i + 1).filter(d => d === 1 || d % 5 === 0).map(d => { const e = el("span", { textContent: d }); e.dataset.day = d; return e; }));
}

function showHistory() {
  const kinds = ["both", "rain"], done = {};
  for (const trigger of kinds) { const months = historyOf(data, { ...s, trigger }), past = months.filter(m => m.complete); done[trigger] = { months, avg: past.reduce((a, m) => a + m.share, 0) / past.length, low: past.reduce((a, m) => m.share < a.share ? m : a), bad: past.filter(m => m.share < .6).length }; }
  const { both, rain } = done, times = n => n === 1 ? "1 month" : `${n} months`, d = done[view];
  $("history-title").textContent = `In ${s.city}, rain-only pledges fell below 60% in ${times(rain.bad)}. Counting hot days cut that to ${both.bad}.`;
  $("history-note").textContent = `${view === "both" ? "Rain or shine" : "Rain only"}: ${pct(d.avg)} collected on average, ${pct(d.low.share)} in the worst month (${monthName(d.low.month)}).`;
  $("view-" + view).checked = true; look.field?.show(d.months, s.month);
  const short = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], years = [...new Set(d.months.map(m => m.month.slice(0, 4)))];
  $("all-months").replaceChildren(el("caption", { textContent: `${view === "both" ? "Rain or shine" : "Rain only"}, share of the limit collected` }), el("thead", {}, el("tr", {}, el("th", { textContent: "Year" }), ...short.map(m => el("th", { textContent: m })))), el("tbody", {}, ...years.map(y => el("tr", {}, el("th", { textContent: y }), ...short.map((_, i) => { const m = d.months.find(q => q.month === `${y}-${String(i + 1).padStart(2, "0")}`); return el("td", { textContent: m ? pct(m.share) : "", className: m && !m.complete ? "part" : m && m.share < .6 ? "low" : "" }); })))));
}

const slide = id => { const e = $(id); e.style.setProperty("--p", (e.value - e.min) / (e.max - e.min) * 100 + "%"); };
function showControls() {
  $("city").value = s.city; $("month").value = s.month; $("trigger-both").checked = s.trigger === "both"; $("trigger-rain").checked = s.trigger === "rain";
  $("limit").value = s.limit / 100; $("limit-out").textContent = rm(s.limit); $("donors").value = s.donors; $("donors-out").textContent = s.donors.toLocaleString("en-MY");
  $("pot").value = s.pot / 100; $("pot-out").textContent = s.pot ? rm(s.pot) : "No sponsor"; $("hot-from").textContent = play.hotFrom.toFixed(1) + " °C"; ["limit", "donors", "pot"].forEach(slide);
}

function showAnimals() {
  $("animals").tBodies[0].replaceChildren(...s.animals.map((a, i) => {
    const box = (key, label) => { const input = el("input", { type: "number", min: 0, max: 100000, step: 10, inputMode: "decimal", id: `animal-${i}-${key}`, value: a[key] / 100 }); input.setAttribute("aria-label", `${a.name}: ${label}`);
      input.oninput = () => { const v = Math.round(Math.min(1e5, Math.max(0, +input.value || 0)) * 100); a[key] = key === "have" ? Math.min(v, a.cost) : v; if (a.have > a.cost) a.have = a.cost; rebuild(); };
      input.onchange = () => { $(`animal-${i}-cost`).value = a.cost / 100; $(`animal-${i}-have`).value = a.have / 100; }; return el("td", {}, input); };
    return el("tr", {}, el("td", { textContent: a.name }), el("td", { textContent: a.need }), box("cost", "monthly cost in RM"), box("have", "money it already has in RM"));
  }));
}

/* ---------- how long an animal will need care, and why ---------- */
const AGES = [0, 1, 2, 3, 4, 6, 9, 12, 18, 24, 30, 36, 60, 84, 120], old = m => m < 1 ? "under a month old" : m < 24 ? `${m} month${m === 1 ? "" : "s"} old` : `${+(m / 12).toFixed(1)} years old`, many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const SAY = {                                // each fact in words, for this listing
  age: x => old(x.Age).replace(/^./, c => c.toUpperCase()), breed: x => ({ 307: "Mixed-breed dog", 266: "Domestic short hair cat" })[x.Breed1] ?? "Its breed", photos: x => x.PhotoAmt ? many(x.PhotoAmt, "photo") : "No photos", sterilized: x => x.Sterilized === 1 ? "Already sterilized" : "Not sterilized yet",
  vaccinated: x => ["", "Vaccinated and dewormed", "Not vaccinated yet", "Vaccines not known"][x.Vaccinated], quantity: x => x.Quantity === 1 ? "Listed alone" : `${x.Quantity} in one listing`, text: () => "Length of the description", place: () => "Listed in Selangor", fee: () => "Free to adopt", gender: x => x.Gender === 1 ? "Male" : "Female", size: () => "Medium size", health: x => x.Health === 1 ? "Healthy" : "Minor injury",
};
const reckon = a => { const e = estimate(model, a.facts); a.cost = costOf(e.days, a.facts, a.vet); return e; };
function showCare() {
  const a = s.animals[caring], x = a.facts, e = estimate(model, x), n = beads(e.p), days = Math.round(e.days), food = costOf(e.days, x), nearest = AGES.reduce((b, m, i) => Math.abs(m - x.Age) < Math.abs(AGES[b] - x.Age) ? i : b, 0);
  $("care-title").textContent = `Of 100 animals like ${a.name}, about ${n[4]} would still be waiting after 100 days.`;
  $("care-days").textContent = `Plan ${days} days now`; $("care-cost").textContent = `${rm(food)} of food at ${rm(FOOD[x.Type])} a day${x.Quantity > 1 ? ` for each of ${x.Quantity}` : ""}` + (a.vet ? `, plus ${rm(a.vet)} for ${a.need.replace("Food and ", "")}` : "");
  $("care-forecast").textContent = `To know how much to raise, RainBowl forecasts about ${Math.round(e.forecast)} days for ${a.name}, or ${rm(costOf(e.forecast, x))} of food. This part is an estimate, since the listings stop at day 100.`; showWait();
  $("typical").textContent = `A typical listing needs about ${Math.round(e.typical)} days. These facts moved ${a.name}'s estimate the most:`;
  const top = e.why.filter(w => Math.abs(w.days) >= .5).slice(0, 5), most = Math.max(12, ...top.map(w => Math.abs(w.days)));
  $("why").replaceChildren(...top.map(w => { const d = Math.round(w.days), bar = el("i", { className: d > 0 ? "more" : "less" }); bar.style.setProperty("--w", Math.abs(w.days) / most); return el("li", {}, el("span", { textContent: SAY[w.fact](x) }), el("span", { className: "bar" }, bar), el("b", { textContent: `${d > 0 ? "+" : "−"}${many(Math.abs(d), "day")}` })); }));
  $("stages").replaceChildren(...["same day", "in a week", "in a month", "in 3 months", "still waiting"].map((t, i) => el("li", { className: "s" + i }, el("b", { textContent: n[i] }), el("span", { textContent: t }))));
  $("care-age").value = nearest; $("care-age-out").textContent = old(x.Age).replace(" old", ""); $("care-photos").value = x.PhotoAmt; $("care-photos-out").textContent = x.PhotoAmt || "None"; $("care-count").value = x.Quantity; $("care-count-out").textContent = x.Quantity; ["care-age", "care-photos", "care-count"].forEach(slide);
  [...$("who").children].forEach((b, i) => b.setAttribute("aria-pressed", i === caring));
  look.sempoa?.write(`100 like ${a.name}`); look.sempoa?.seat(slug(a.name)); look.sempoa?.count(n);
}
const LONGEST = 400;                         // the last day on the "still waiting" slider
function showWait() {                        // one bag for the plan, then a bag for each month the animal is still waiting
  const a = s.animals[caring], x = a.facts, days = Math.round(estimate(model, x).days), day = +$("care-wait").value, pay = paidBy(day, days, x), bags = 1 + Math.round((LONGEST - days) / MONTH), row = $("bags");
  while (row.children.length > bags) row.lastChild.remove(); while (row.children.length < bags) row.append(el("i"));
  [...row.children].forEach((b, i) => { b.style.flexGrow = i ? Math.min(MONTH, LONGEST - days - (i - 1) * MONTH) : days; b.className = i <= pay.topUps ? "paid" : ""; });
  $("care-wait-name").textContent = `${a.name} is still waiting on`; $("care-wait-out").textContent = `day ${day}`; slide("care-wait");
  $("care-paid").textContent = pay.topUps ? `${rm(pay.first)} at the start, then ${many(pay.topUps, "monthly top-up")} of ${rm(pay.month)}. That's ${rm(pay.total)} so far.` : `${rm(pay.first)} at the start covers this. No top-ups yet.`;
}
function tune(key, value) { const a = s.animals[caring]; a.facts[key] = value; reckon(a); showAnimals(); rebuild(); showCare(); }

/* ---------- the 3D pictures: each one loads when you get near it ---------- */
const nearby = (e, make) => new IntersectionObserver((es, o) => { if (es.some(x => x.isIntersecting)) { o.disconnect(); make().catch(err => { console.error(err); e.closest(".view")?.setAttribute("hidden", ""); if (e.id === "field") document.querySelector("#history details").open = true; }); } }, { rootMargin: "700px" }).observe(e);
const again = () => { const was = before; show(); before = was < 0 ? at : before; };
async function loadPictures() {
  await document.fonts.load("74px Rakkas").catch(() => {});
  try {
    const { makeStage } = await import("./look/stage.js");
    look.stage = await makeStage($("scene"), "./", { onPick: i => meet(i), onPlace: list => [...$("bowls").children].forEach((li, i) => { const p = list[i]; move(li, p.x, p.y + 6); li.style.visibility = met >= 0 && met !== i ? "hidden" : ""; }) });
    await look.stage.setCity(slug(s.city)); before = -1; show(); look.stage.settle(); $("stage").classList.add("ready");
    addEventListener("pointermove", e => { if (still.matches || e.pointerType === "touch") return; $("receipt").style.setProperty("--ry", (-9 + (e.clientX / innerWidth - .5) * 16).toFixed(1) + "deg"); $("receipt").style.setProperty("--rx", (1 - (e.clientY / innerHeight - .5) * 8).toFixed(1) + "deg"); }, { passive: true });
  } catch (e) { console.error(e); }                                       // no WebGL: the picture behind stays, and every number still works
  nearby($("gauges"), async () => {
    const { makeGauges } = await import("./look/gauges.js"), tip = $("tip");
    look.gauges = await makeGauges($("gauges"), "./", { onDay: d => { goTo(d); $("day").focus({ preventScroll: true }); }, onHover: (i, w, p) => { tip.hidden = i < 0; if (i < 0) return; tip.replaceChildren(el("b", { textContent: say(dateOf(s.month, i + 1), { weekday: "short", day: "numeric", month: "short" }) }), w ? `${w.rain.toFixed(1)} mm, ${w.tmax.toFixed(1)} °C` : "Not here yet"); const W = $("gauges").clientWidth; move(tip, Math.max(0, Math.min(W - tip.offsetWidth, p[0] - tip.offsetWidth / 2)), -tip.offsetHeight + 4); },
      onPlace: list => [...$("ticks").children].forEach(t => { const p = list[t.dataset.day - 1]; if (p) t.style.left = p[0] + "px"; }) }); showStrip(); look.gauges.day(at);
  });
  nearby($("river"), async () => {
    const { makeRiver } = await import("./look/river.js"), box = $("river-labels"), posts = [0, 5, 10, 15, 20, 25, 31].map(d => el("div", { className: "post", textContent: d })), lo = el("div", { className: "sign" }), hi = el("div", { className: "sign" }), boat = el("div", { className: "boat" }); box.append(...posts, lo, hi, boat);
    look.river = await makeRiver($("river"), "./", { onPlace: p => { const f = play.forecast, n = play.frames[Math.min(at, play.frames.length - 1)].count, put = (e, q, text, dy = 0) => { if (text !== undefined && e.textContent !== text) e.textContent = text; e._w ||= 0; if (e._t !== text) { e._t = text; e._w = e.offsetWidth; e._h = e.offsetHeight; } move(e, Math.max(4, Math.min(box.clientWidth - e._w - 4, q[0] - e._w / 2)), q[1] - e._h + dy); };
      p.ticks.forEach((t, i) => put(posts[i], [t[1], t[2]], String(t[0]), 22)); put(lo, p.lo, `At least ${f.p10}`); put(hi, p.hi, `At most ${f.p90}`); put(boat, p.boat, `${n} so far`); } }); again();
  });
  nearby($("jars"), async () => {
    const { makeJars } = await import("./look/jars.js"), box = $("jar-labels");
    look.jars = await makeJars($("jars"), "./", { onPlace: p => { [...box.children].slice(0, 4).forEach((d, i) => { const half = d.offsetWidth / 2 + 4; d.style.transform = `translate(${Math.max(half, Math.min(box.clientWidth - half, p.jars[i][0])).toFixed(1)}px,${p.jars[i][1].toFixed(1)}px) translateX(-50%)`; }); const r = box.lastChild; r._w ||= r.offsetWidth; const w = r.offsetWidth; move(r, Math.min(box.clientWidth - w - 4, p.ring[0] + 4), p.ring[1] - 11); } }); again();
  });
  nearby($("sempoa"), async () => {
    const { makeSempoa } = await import("./look/sempoa.js"), narrow = matchMedia("(max-width:900px)");
    look.sempoa = await makeSempoa($("sempoa"), "./", { place: (w, h) => { if (narrow.matches) return { x: 0, y: 0, w, h: h - 34 }; const r = $("card").getBoundingClientRect(), c = $("sempoa").getBoundingClientRect(); return { x: 0, y: 0, w: Math.max(300, r.left - c.left), h: h - 30 }; } }); showCare(); $("care").classList.add("ready");
  });
  nearby($("field"), async () => {
    const { makeField } = await import("./look/field.js"), box = $("field-labels"), tip = $("field-tip"), ms = [..."JFMAMJJASOND"].map(m => el("span", { textContent: m })), ys = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"].map(y => el("span", { textContent: y })), string = el("span", { className: "string", textContent: "60%" }); box.append(...ms, ...ys, string);
    look.field = await makeField($("field"), { onPick: m => { s.trigger = view; open(s.city, m.month); $("stage").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" }); },
      onHover: (m, p) => { tip.hidden = !m; if (!m) return; tip.replaceChildren(el("b", { textContent: monthName(m.month) }), `${pct(m.share)} collected${m.complete ? "" : " so far"}, ${m.count} weather days`); move(tip, Math.max(4, Math.min(box.clientWidth - tip.offsetWidth - 4, p[0] - tip.offsetWidth / 2)), Math.max(0, p[1] - tip.offsetHeight - 4)); },
      onPlace: p => { p.months.forEach((q, i) => { ms[i].style.transform = `translate(${q[0]}px,${q[1]}px) translate(-50%,-50%)`; }); p.years.forEach((q, i) => { ys[i].style.transform = `translate(${Math.max(40, q[0])}px,${q[1]}px) translate(-100%,-50%)`; }); string.style.transform = `translate(${Math.min(box.clientWidth - 40, p.string[0] + 4)}px,${p.string[1]}px) translateY(-50%)`; } });
    const want = view; if (want === "both" && !still.matches) { view = "rain"; showHistory(); new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); setTimeout(() => { if (view === "rain" && !touched) { view = "both"; showHistory(); } }, 1900); } }, { threshold: .5 }).observe($("field")); } else showHistory();
  });
}

/* ---------- start ---------- */
let touched = false; const goTo = day => { at = Math.max(0, Math.min(lastStep(), day)); show(); setPlaying(false); };
function wire() {
  $("city").onchange = e => open(e.target.value, s.month);
  $("month").onchange = e => open(s.city, e.target.value);
  for (const t of ["both", "rain"]) { $("trigger-" + t).onchange = () => { s.trigger = t; rebuild(); }; $("view-" + t).onchange = () => { view = t; touched = true; showHistory(); }; }
  $("limit").oninput = e => { s.limit = e.target.value * 100; rebuild(); };
  $("donors").oninput = e => { s.donors = +e.target.value; rebuild(); };
  $("pot").oninput = e => { s.pot = e.target.value * 100; rebuild(); };
  $("play").onclick = () => setPlaying(!timer);
  $("day").oninput = e => goTo(+e.target.value);                              // arrow keys
  $("care-wait").oninput = showWait; $("care-age").oninput = e => tune("Age", AGES[e.target.value]); $("care-photos").oninput = e => tune("PhotoAmt", +e.target.value); $("care-count").oninput = e => tune("Quantity", +e.target.value);
  $("meet-why").onclick = () => { caring = met; showCare(); $("care").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" }); };
  $("meet-close").onclick = () => { const i = met; meet(-1); $("bowls").children[i]?.firstChild.focus({ preventScroll: true }); };
  addEventListener("keydown", e => { if (e.key === "Escape" && met >= 0) $("meet-close").click(); });
  $("invite").hidden = window.self !== window.top; $("invite").onclick = invite;   // inside a preview frame the address isn't the real one
  $("reset").onclick = () => { setPlaying(false); s = structuredClone(START); at = 12; writeLink(); look.stage?.setCity(slug(s.city)); meet(-1); showAnimals(); rebuild(); showCare(); setPlaying(false); };
  addEventListener("hashchange", () => { if (readLink()) { at = 0; look.stage?.setCity(slug(s.city)); rebuild(); setPlaying(true); } });
}

async function start() {
  const get = async name => { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`${name}.json: ${r.status}`); return r.json(); };
  const [prices, days, care] = await Promise.all([get("prices"), get("days"), get("care")]); model = care; START.animals.forEach(reckon); s = structuredClone(START);
  data = { prices: prices.prices, days: days.days };
  recall(); readLink(); view = s.trigger;
  $("city").append(...Object.keys(data.prices).map(c => new Option(c, c)));
  $("month").append(...Object.keys(data.prices[s.city]).reverse().map(m => new Option(monthName(m), m)));
  $("data-to").textContent = `Data to ${say(new Date(days.data_to + "T00:00:00Z"), { day: "numeric", month: "long", year: "numeric" })}.`;
  $("bowls").append(...s.animals.map((a, i) => el("li", {}, el("button", { type: "button", onclick: () => meet(i) }, el("b", { textContent: a.name }), el("span")))));
  $("jar-labels").append(...Array.from({ length: 4 }, () => el("div", {}, el("b"), el("span"))), el("div", { className: "promise" }));
  $("who").append(...s.animals.map((a, i) => el("button", { type: "button", textContent: a.name, onclick: () => { caring = i; showCare(); } })));
  showAnimals(); wire(); at = 12; rebuild(); showCare();
  await loadPictures();
  if (!still.matches && !touched && at === 12 && scrollY < 200) setTimeout(() => { if (at === 12 && !timer && met < 0) { at = 0; before = -1; show(); setPlaying(true); } }, 1600);   // the month plays itself once
}
start().catch(e => { console.error(e); $("verdict").textContent = "The weather files didn't load"; $("effect").textContent = "Reload the page. If you opened it from a folder, start a local server first: python3 -m http.server"; });
