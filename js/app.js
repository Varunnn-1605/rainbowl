// The page: reads the controls, asks replay.js for the month, and shows one frame of it.
import { PAYS } from "./rules.js";
import { playMonth, historyOf, daysIn } from "./replay.js";
import { drawStreet, drawBowls, fillBowls, makeRain } from "./scene.js";

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const rm = (sen, digits = sen % 100 && Math.abs(sen) < 1e5 ? 2 : 0) => (sen < 0 ? "−" : "") + "RM" + (Math.abs(sen) / 100).toLocaleString("en-MY", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = sen => rm(Math.round(sen / 100) * 100, 0);
const pct = share => Math.round(share * 100) + "%";
const dateOf = (month, day) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1, day));
const say = (date, options) => date.toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
const monthName = month => say(dateOf(month, 1), { month: "long", year: "numeric" });
const slug = text => text.toLowerCase().replaceAll(" ", "-");

const START = {
  city: "Kuala Lumpur", month: "2024-04", trigger: "both", limit: 2000, donors: 100, pot: 50000,
  animals: [
    { name: "Kopi", kind: "dog", need: "Food", cost: 36000, have: 21600 },
    { name: "Santan", kind: "cat", need: "Food", cost: 24000, have: 2400 },
    { name: "Roti", kind: "dog", need: "Food and skin treatment", cost: 60000, have: 12000 },
    { name: "Kaya", kind: "cat", need: "Food", cost: 24000, have: 18000 },
    { name: "Kicap", kind: "cat", need: "Surgery bill", cost: 180000, have: 20000 },
    { name: "Onde", kind: "dog", need: "Food", cost: 38000, have: 19000 },
  ],
};
const SKY = { S: "storm", R: "rain", H: "hot", "-": "calm" };
const KEY = "rainbowl-replay-1";

let data, s = structuredClone(START), play = null, at = 0, timer = 0, rainfall;

/* ---------- remember settings in this browser, and share a month by link ---------- */
function remember() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: nothing to do */ } }
function recall() {
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (old && data.prices[old.city]?.[old.month] && PAYS[old.trigger] && old.animals?.length === START.animals.length && [old.limit, old.donors, old.pot].every(Number.isFinite)) s = { ...s, ...old };
  } catch { /* unreadable: start fresh */ }
}
function readLink() {
  const hash = location.hash.slice(1), city = Object.keys(data.prices).find(c => hash.startsWith(slug(c) + "-")), month = city && hash.slice(slug(city).length + 1);
  if (!city || !data.prices[city][month] || (city === s.city && month === s.month)) return false;
  s.city = city; s.month = month; return true;
}
function writeLink() { const hash = `#${slug(s.city)}-${s.month}`; if (location.hash !== hash) history.replaceState(null, "", hash); }

/* ---------- one step of work: settings changed, or the day changed ---------- */
function rebuild() {                       // settings changed: work out the whole month again
  play = playMonth(data, s);
  at = Math.min(at, lastStep());
  remember(); showControls(); showStrip(); showHistory(); show();
}
const lastStep = () => play.frames.length - 1 + (play.complete ? 1 : 0);   // one extra step for month end
const atEnd = () => at > play.frames.length - 1;

function show() {                          // the day changed: show one frame
  const f = play.frames[Math.min(at, play.frames.length - 1)], end = atEnd() ? play.end : null;
  showWords(f, end); showBill(f); showForecast(f); showMoney(f, end); showLedger(f, end);
  const bowls = end || f;
  fillBowls($("bowls"), s.animals.map((a, i) => a.cost ? Math.min(1, (a.have + bowls.gets[i]) / a.cost) : 1));
  const sky = end || !f.day ? "calm" : SKY[f.verdict];
  $("stage").dataset.sky = sky; rainfall(sky === "rain" || sky === "storm" ? f.rain : 0);
  $("day").value = at; $("day").setAttribute("aria-valuetext", `${$("date").textContent}. ${$("verdict").textContent}`);
  [...$("cells").children].forEach((c, i) => { c.classList.toggle("on", i + 1 === at); c.classList.toggle("past", i + 1 <= at); });
}

/* ---------- playing ---------- */
function setPlaying(on) {
  clearTimeout(timer); timer = 0;
  if (on) { if (at >= lastStep()) { at = 0; show(); } timer = setTimeout(tick, 350); }
  $("play-word").textContent = on ? "Pause" : at >= lastStep() ? "Again" : "Play";
  $("play-icon").setAttribute("d", on ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4v16l13-8z");
}
function tick() { at++; show(); at >= lastStep() ? setPlaying(false) : timer = setTimeout(tick, +$("speed").value); }
function open(city, month) { s.city = city; s.month = month; at = 0; writeLink(); rebuild(); setPlaying(true); }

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
    head = { S: `Storm day, ${f.rain.toFixed(0)} mm`, R: `Rain day, ${f.rain.toFixed(0)} mm`, H: `Hot day, ${f.tmax.toFixed(1)} °C`, "-": "Quiet day" }[f.verdict];
    if (f.charge) text = `${rm(f.charge, 2)} goes on each bill.` + (f.match ? ` The sponsor ${f.match === f.today ? "doubles it" : "adds the last of the pot"}.` : f.verdict === "S" && s.pot ? " The sponsor's pot is empty." : "");
    else if (!PAYS[s.trigger].has(f.verdict)) text = f.verdict === "H" ? "This pledge only counts rain, so nothing is billed." : `${f.rain.toFixed(1)} mm of rain and ${f.tmax.toFixed(1)} °C. Nothing is billed.`;
    else text = "The limit is already reached, so nothing more is billed.";
    if (!play.complete && at === play.frames.length - 1) text += " The rest of this month hasn't happened yet.";
  }
  $("date").textContent = date; $("verdict").textContent = head; $("effect").textContent = text;
}

function showBill(f) {
  $("billed").textContent = rm(f.billed, 2); $("limit-of").textContent = `of ${rm(s.limit)}`; $("bill-bar").style.width = pct(f.billed / s.limit);
  $("bill-note").textContent = f.billed >= s.limit ? "One donor's bill. Limit reached, no more charges." : `One donor's bill. ${rm(play.price, 2)} per weather day.`;
}

function showForecast(f) {
  const { p10, p50, p90 } = play.forecast, x = n => n / 31 * 100 + "%", n = f.count, over = at >= play.frames.length - 1 && play.complete;
  $("forecast-title").textContent = over ? `The model expected ${p10} to ${p90} weather days. ${n} came${n < p10 ? ", fewer than it allowed for" : n > p90 ? ", more than it allowed for" : ""}.` : `${n} weather day${n === 1 ? "" : "s"} so far. The model expected ${p10} to ${p90} by month end.`;
  $("range").style.left = x(p10); $("range").style.width = x(Math.max(.4, p90 - p10)); $("middle").style.left = x(p50); $("count").style.left = x(n);
  $("range-low").textContent = p10; $("range-low").style.left = x(p10); $("range-high").textContent = p90; $("range-high").style.left = x(p90);
  $("forecast-text").textContent = `The band is where the count should land in 8 months out of 10, and the upright line is the middle of the forecast. It was made on the first of the month from earlier weather only. The red dot is the real count.`;
}

function showMoney(f, end) {
  const promised = Math.round(.95 * play.forecast.expected * s.limit * s.donors), scale = Math.max(s.limit * s.donors, f.pledged + f.matched, promised);
  const rows = [["Billed to donors", f.pledged, "var(--red)"], ["Added by the storm sponsor", f.matched, "var(--storm)"], ["Promised to rescuers", promised, "var(--rain)"]];
  if (end) rows.push([end.toReserve >= 0 ? "Goes into the reserve" : "Comes from the reserve", Math.abs(end.toReserve), "var(--hot)"]);
  $("money-title").textContent = end ? `${whole(end.paid)} reaches the animals this month` : `${whole(f.pledged + f.matched)} raised so far from ${s.donors.toLocaleString("en-MY")} donors${s.pot ? " and a sponsor" : ""}`;
  $("flows").replaceChildren(...rows.map(([name, value, colour]) => { const bar = el("i"); bar.style.width = value / scale * 100 + "%"; bar.style.background = colour; return el("div", { className: "flow" }, el("span", { textContent: name }), el("div", {}, bar), el("b", { textContent: whole(value) })); }));
  const left = (end || f).left;
  $("money-text").textContent = (left > 0 ? `Every bowl is full, so ${whole(left)} waits for the next animals. ` : "") + (!s.pot ? "There is no storm sponsor. " : f.pot ? `${whole(f.pot)} is left in the sponsor's pot. ` : "The sponsor's pot is empty. ") + "Rescuers are promised the same amount whatever the weather does.";
}

function showLedger(f, end) {
  const rows = play.frames.slice(1, f.day + 1).filter(d => d.charge > 0).reverse().map(d => el("tr", {},
    el("td", { textContent: say(dateOf(s.month, d.day), { day: "numeric", month: "short" }) }),
    el("td", {}, el("span", { className: "dot " + d.verdict }), d.verdict === "H" ? `${d.tmax.toFixed(1)} °C` : `${d.rain.toFixed(1)} mm`),
    ...[rm(d.charge, 2), rm(d.today), d.match ? rm(d.match) : "none"].map(t => el("td", { textContent: t }))));
  if (!rows.length) rows.push(el("tr", {}, el("td", { colSpan: 5, textContent: "No charges yet. Press play or pick a later day." })));
  $("entries").replaceChildren(...rows);
}

function showStrip() {
  const n = daysIn(s.month), cells = [];
  for (let d = 1; d <= n; d++) {
    const w = play.frames[d], bar = el("i"); if (w) bar.style.height = Math.max(5, Math.min(100, Math.sqrt(w.rain / 90) * 100)) + "%";
    cells.push(el("div", { className: `cell ${w ? w.verdict : "gone"}` }, bar, ...(d === 1 || d % 5 === 0 && d < 30 ? [el("span", { textContent: d })] : [])));
  }
  if (play.complete) cells.push(el("div", { className: "cell gone" }, el("i"), el("span", { textContent: "End" })));
  $("cells").replaceChildren(...cells); $("day").max = lastStep();
}

function showHistory() {
  const kinds = [["both", "Rain or shine"], ["rain", "Rain only"]], done = {};
  $("charts").replaceChildren(...kinds.map(([trigger, name]) => {
    const months = historyOf(data, { ...s, trigger }), past = months.filter(m => m.complete), avg = past.reduce((a, m) => a + m.share, 0) / past.length, low = past.reduce((a, m) => m.share < a.share ? m : a);
    done[trigger] = { avg, low, bad: past.filter(m => m.share < .6).length };
    const bars = el("div", { className: "bars" }, ...months.map(m => { const b = el("i", { title: `${monthName(m.month)}: ${pct(m.share)}${m.complete ? "" : " so far"}`, className: (m.complete ? m.share < .6 ? "low " : "" : "part ") + (m.month === s.month && trigger === s.trigger ? "sel" : "") }); b.style.height = m.share * 100 + "%"; return b; }));
    bars.onclick = e => { const r = bars.getBoundingClientRect(), m = months[Math.min(months.length - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * months.length)))]; s.trigger = trigger; open(s.city, m.month); $("stage").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); };
    const years = el("div", { className: "years" }, ...[...new Set(months.map(m => m.month.slice(0, 4)))].map(y => { const x = el("span", { textContent: y }); x.style.flex = months.filter(m => m.month.startsWith(y)).length; return x; }));
    return el("div", { className: "hist " + trigger }, el("h3", { textContent: `${name}: ${pct(avg)} on average, ${pct(low.share)} in the worst month (${monthName(low.month)})` }), bars, years);
  }));
  const { both, rain } = done, times = n => n === 1 ? "1 month" : `${n} months`;
  $("history-title").textContent = `In ${s.city}, rain-only pledges fell below 60% in ${times(rain.bad)}. Counting hot days cut that to ${both.bad}.`;
}

function showControls() {
  $("city").value = s.city; $("month").value = s.month; $("trigger-both").checked = s.trigger === "both"; $("trigger-rain").checked = s.trigger === "rain";
  $("limit").value = s.limit / 100; $("limit-out").textContent = rm(s.limit); $("donors").value = s.donors; $("donors-out").textContent = s.donors.toLocaleString("en-MY");
  $("pot").value = s.pot / 100; $("pot-out").textContent = s.pot ? rm(s.pot) : "No sponsor"; $("hot-from").textContent = play.hotFrom.toFixed(1) + " °C";
}

function showAnimals() {
  $("animals").tBodies[0].replaceChildren(...s.animals.map((a, i) => {
    const box = (key, label) => { const input = el("input", { type: "number", min: 0, max: 100000, step: 10, inputMode: "decimal", id: `animal-${i}-${key}`, value: a[key] / 100 }); input.setAttribute("aria-label", `${a.name}: ${label}`);
      input.oninput = () => { const v = Math.round(Math.min(1e5, Math.max(0, +input.value || 0)) * 100); a[key] = key === "have" ? Math.min(v, a.cost) : v; if (a.have > a.cost) a.have = a.cost; rebuild(); };
      input.onchange = () => { $(`animal-${i}-cost`).value = a.cost / 100; $(`animal-${i}-have`).value = a.have / 100; }; return el("td", {}, input); };
    return el("tr", {}, el("td", { textContent: a.name }), el("td", { textContent: a.need }), box("cost", "monthly cost in RM"), box("have", "money it already has in RM"));
  }));
}

/* ---------- start ---------- */
function wire() {
  $("city").onchange = e => open(e.target.value, s.month);
  $("month").onchange = e => open(s.city, e.target.value);
  for (const t of ["both", "rain"]) $("trigger-" + t).onchange = () => { s.trigger = t; rebuild(); };
  $("limit").oninput = e => { s.limit = e.target.value * 100; rebuild(); };
  $("donors").oninput = e => { s.donors = +e.target.value; rebuild(); };
  $("pot").oninput = e => { s.pot = e.target.value * 100; rebuild(); };
  $("play").onclick = () => setPlaying(!timer);
  const goTo = day => { at = Math.max(0, Math.min(lastStep(), day)); show(); setPlaying(false); };
  $("day").oninput = e => goTo(+e.target.value);                              // arrow keys
  const strip = $("cells").parentElement, pick = e => { const r = $("cells").getBoundingClientRect(); goTo(Math.ceil((e.clientX - r.left) / r.width * $("cells").children.length)); };
  strip.onpointerdown = e => { strip.setPointerCapture(e.pointerId); pick(e); $("day").focus({ preventScroll: true }); };
  strip.onmousedown = e => e.preventDefault();                                // keep the focus, so arrow keys work after a click
  strip.onpointermove = e => { if (strip.hasPointerCapture(e.pointerId)) pick(e); };
  $("reset").onclick = () => { setPlaying(false); s = structuredClone(START); at = 12; writeLink(); showAnimals(); rebuild(); setPlaying(false); };
  addEventListener("hashchange", () => { if (readLink()) { at = 0; rebuild(); setPlaying(true); } });
}

async function start() {
  const get = async name => { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`${name}.json: ${r.status}`); return r.json(); };
  const [prices, days] = await Promise.all([get("prices"), get("days")]);
  data = { prices: prices.prices, days: days.days };
  recall(); readLink();
  $("city").append(...Object.keys(data.prices).map(c => new Option(c, c)));
  $("month").append(...Object.keys(data.prices[s.city]).reverse().map(m => new Option(monthName(m), m)));
  $("data-to").textContent = `Data to ${say(new Date(days.data_to + "T00:00:00Z"), { day: "numeric", month: "long", year: "numeric" })}.`;
  drawStreet($("street")); drawBowls($("bowls"), s.animals); rainfall = makeRain($("rain")); showAnimals(); wire();
  at = 12; rebuild();
}
start().catch(e => { console.error(e); $("verdict").textContent = "The weather files didn't load"; $("effect").textContent = "Reload the page. If you opened it from a folder, start a local server first: python3 -m http.server"; });
