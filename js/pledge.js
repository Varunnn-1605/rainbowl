// The pledge page: ask the service, then show its answer in the panel, the book, the jars and on the line.
// No sum of money is worked out here except the preview before you pledge, which uses the same rules as the service.
import { connect, practice } from "./service.js";
import { priceOf } from "./rules.js";
import { daysIn } from "./replay.js";
import { workOut } from "../service/src/seal.js";
import { batik } from "./look/batik.js";

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const rm = (sen, d = sen % 100 ? 2 : 0) => (sen < 0 ? "−" : "") + "RM" + (Math.abs(sen) / 100).toLocaleString("en-MY", { minimumFractionDigits: d, maximumFractionDigits: d }), whole = sen => rm(Math.round(sen / 100) * 100, 0);
const day = (iso, o) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...o }), long = iso => day(iso, { weekday: "long", day: "numeric", month: "long" }), short = iso => day(iso, { day: "numeric", month: "short" }), monthName = m => day(m + "-01", { month: "long", year: "numeric" }), onlyMonth = m => day(m + "-01", { month: "long" });
const mm = r => (r < 20 && r >= 19.5) || (r < 10 && r >= 9.5) ? r.toFixed(1) : r.toFixed(0), slug = t => t.toLowerCase().replaceAll(" ", "-"), still = matchMedia("(prefers-reduced-motion:reduce)"), wait = ms => new Promise(r => setTimeout(r, ms));
const SKY = { S: "storm", R: "rain", H: "hot", "-": "calm" }, KEY = "rainbowl-pledge-1", MAX_ROWS = 16;
const store = { get: () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, set: v => { try { localStorage.setItem(KEY, JSON.stringify({ ...store.get(), ...v })); } catch { /* private mode: the link still works */ } } };

let data, shared = null, svc = null, who = null, me = null, pub = null, rec = null, bent = null, at = 0, playing = false, busy = false;
const look = { ledger: null, jars: null, line: null };

/* ---------- before you pledge ---------- */
const form = () => ({ city: $("city").value, month: $("month").value, limit_sen: $("limit").value * 100, method: $("method-works").checked ? "works" : "fails" });
const slide = e => e.style.setProperty("--p", (e.value - e.min) / (e.max - e.min) * 100 + "%");
function quote() {
  const f = form(), month = shared && !$("month-label").hidden ? f.month : shared ? pub.month.month : f.month, card = data.prices[f.city][month]?.both ?? Object.values(data.prices[f.city]).at(-1).both, rate = priceOf(f.limit_sen, card.days_to_limit), low = Math.min(f.limit_sen, card.p10 * rate), high = Math.min(f.limit_sen, card.p90 * rate);
  $("limit-out").textContent = rm(f.limit_sen); slide($("limit"));
  $("quote").textContent = `That's ${rm(rate, 2)} for each weather day in ${onlyMonth(month)}. In 8 months out of 10 the bill should come to between ${whole(low)} and ${whole(high)}.`;
  look.ledger?.setCity(slug(f.city));
  look.ledger?.write([{ title: "My pledge", rows: [{ what: f.city }, { what: "" }, { what: `Up to ${rm(f.limit_sen)} a month` }, { what: `${rm(rate, 2)} a weather day` }] }, { title: monthName(month), rows: [] }, null, null]); look.ledger?.coins(0, 0);
}

async function make(e) {
  e.preventDefault(); if (busy) return; busy = true; const f = form(), b = $("submit"); b.disabled = true; b.textContent = "Writing it down";
  try {
    svc = shared ?? await practice(data, f.month);
    const made = await svc.ask("POST", "pledges", { city: f.city, limit_sen: f.limit_sen, method: f.method }); who = { id: made.id, key: made.key };
    if (svc.live) store.set({ mine: who }); else store.set({ last: f });
    await refresh(); swap(true); look.ledger?.cheer();
  } catch (err) { fail(err); } finally { busy = false; b.disabled = false; b.textContent = "Make this pledge"; }
}
const fail = err => { console.error(err); $("quote").textContent = err.message; };
function swap(mine) { $("make").hidden = mine; $("mine").hidden = !mine; if (mine) $("title").focus({ preventScroll: true }); $("rehearse").hidden = !svc?.live; $("link-row").hidden = !svc?.live; }

/* ---------- ask, then show ---------- */
async function refresh(stepped = false) {
  [me, pub] = await Promise.all([svc.ask("GET", "pledges/" + who.id, null, who.key), svc.ask("GET", "book")]);
  showMine(); showBook(stepped); showMoney(stepped); await showRecord(stepped);
}
const nobody = () => ({ complete_to: pub.complete_to, days: [], terms: [], payments: [], months: [], pledge: { limit_sen: 0, starts_on: pub.complete_to } });
/** The month on show: the one being billed, or the one that has just closed. */
function view(me_ = me ?? nobody()) {
  const me = me_, seen = me.complete_to.slice(0, 7), days = me.days.filter(d => d.date.slice(0, 7) === seen), started = days.length > 0, month = started ? seen : me.next?.month ?? me.pledge.starts_on.slice(0, 7), term = me.terms.find(t => t.month === month), pay = me.payments.find(p => p.month === month), closed = started ? me.months.find(m => m.month === month) : null, sum = k => days.reduce((t, d) => t + d[k], 0);
  return { month, days, started, limit: term?.limit_sen ?? me.pledge.limit_sen, rate: term?.rate_sen ?? me.next?.rate_sen, billed: sum("sen"), matched: sum("match_sen"), count: days.filter(d => d.sen > 0).length, last: days.at(-1), pay, closed, ended: started && +me.complete_to.slice(8) === daysIn(month) };
}

function showMine() {
  const s = view(), p = me.pledge, d = s.last; let news, head = monthName(s.month), when = `Pledge ${p.id}, ${p.city}`;
  if (p.status === "stopped") news = s.billed && !s.ended ? `This pledge has stopped. The ${rm(s.billed, 2)} already on the bill is paid at month end.` : "This pledge has stopped. Nothing more will be added.";
  else if (!s.started) news = svc.live ? `Your pledge in ${p.city} starts on ${long(p.starts_on)}, so weather that has already happened costs nothing. The first line shows up here the morning after.` : `Your pledge in ${p.city} is in the book. Play the month to see what the weather did.`;
  else {
    head = { S: `Storm day, ${mm(d.rain_mm)} mm`, R: `Rain day, ${mm(d.rain_mm)} mm`, H: `Hot day, ${d.tmax_c.toFixed(1)} °C`, "-": "Quiet day" }[d.verdict]; when = long(d.date) + ", " + p.city;
    news = (d.sen ? `${rm(d.sen, 2)} added${d.match_sen === d.sen ? ", and the sponsor doubled it" : d.match_sen ? `, and the sponsor added its last ${rm(d.match_sen, 2)} for today` : ""}.` : p.status === "paused" && !s.ended ? "The pledge is paused." : p.status === "payment" && !s.ended ? "Nothing is added until the last bill is paid." : d.verdict === "-" ? `${d.rain_mm.toFixed(1)} mm of rain and ${d.tmax_c.toFixed(1)} °C. Nothing added.` : s.billed >= s.limit ? "Your limit is reached, so nothing added." : "Nothing added.");
  }
  if (s.ended) { head = "Month end"; news += ` That was the last day of ${onlyMonth(s.month)}.`; } else if (svc.done && !svc.live) news += " That's as far as the real weather goes.";
  if (p.status === "stopped" && !s.ended) head = "Stopped"; $("title").textContent = head; $("when").textContent = when; $("news").textContent = news; $("billed").textContent = rm(s.billed, 2); $("of").textContent = `of ${rm(s.limit)}`; $("bar").style.width = s.billed / s.limit * 100 + "%";
  $("note").textContent = s.ended ? "" : s.rate ? `${rm(s.rate, 2)} for each weather day in ${onlyMonth(s.month)}.` : `${onlyMonth(s.month)}'s price is set on the first of the month.`;
  // month end
  $("after").hidden = !s.closed || !s.pay; $("fix-row").hidden = !me.payments.some(q => q.status === "failed");
  if (s.closed && s.pay) {
    const paid = s.pay.status === "paid", fed = s.closed.animals, others = pub.people + pub.testers - 1;
    $("after-title").textContent = paid ? `Your ${rm(s.pay.sen, 2)} was paid` : `The ${rm(s.pay.sen, 2)} payment failed`;
    $("after-text").textContent = paid ? `${rm(s.pay.fee_sen, 2)} of it went on the card fee${s.matched ? `, and the sponsor added ${rm(s.matched, 2)} because it stormed` : ""}. With ${others} other pledges, it put ${whole(s.closed.paid)} into the bowls.` : `The reserve covered it, so the animals still got ${whole(s.closed.paid)}. The pledge waits until the bill is paid.`;
    $("fed").replaceChildren(...fed.map(a => { const w = pub.animals.find(x => x.name === a.name); return el("li", {}, el("span", { textContent: `${a.name}, ${a.need.toLowerCase()}` }), el("span", { textContent: "+" + whole(a.sen) }), el("div", { className: "meter" }, el("i", { className: "had", style: `width:${w.have_sen / w.cost_sen * 100}%` }), el("i", { style: `width:${a.sen / w.cost_sen * 100}%` }))); }));
  } else if (s.ended && !s.pay) { $("after").hidden = false; $("after-title").textContent = "Nothing to pay this month"; $("after-text").textContent = "No weather day was billed, so no payment was taken."; $("fed").replaceChildren(); }
  // buttons
  $("run").hidden = svc.live || (svc.done && s.ended); $("go").textContent = playing ? "Pause" : s.ended ? `Go on to ${onlyMonth(me.next?.month ?? s.month)}` : s.started ? "Play on" : "Play the month"; $("next").disabled = playing || svc.done; $("go").disabled = svc.done && !playing;
  $("pause").textContent = p.status === "paused" ? "Start again" : "Pause"; $("change").hidden = p.status === "stopped"; if (!$("change").open) { $("new-limit").value = p.limit_sen / 100; $("new-limit-out").textContent = rm(p.limit_sen); slide($("new-limit")); }
}

function showBook(stepped) {
  if (!look.ledger) return; const s = view(), p = me.pledge, WORD = { S: "Storm", R: "Rain", H: "Heat" };
  const rows = s.days.filter(d => d.sen).map(d => ({ day: String(+d.date.slice(8)), what: `${WORD[d.verdict]}, ${d.verdict === "H" ? d.tmax_c.toFixed(0) + " °C" : mm(d.rain_mm) + " mm"}`, sen: (d.sen / 100).toFixed(2), twice: d.match_sen > 0 })), sum = `${rm(s.billed, 2)} of ${rm(s.limit)}`, over = rows.length > MAX_ROWS;
  const pages = [{ title: "My pledge", rows: [{ what: p.city }, { what: "" }, { what: `Up to ${rm(s.limit)} a month` }, { what: s.rate ? `${rm(s.rate, 2)} a weather day` : "" }, { what: `Starts ${day(p.starts_on, { day: "numeric", month: "long" })}` }, { what: "" }, { what: `Pledge ${p.id}`, size: 40 }] },
    { title: monthName(s.month), rows: rows.slice(0, MAX_ROWS), sum: over || !rows.length ? null : sum }, { title: over ? `${onlyMonth(s.month)}, page 2` : "", rows: rows.slice(MAX_ROWS), sum: over ? sum : null }, null];
  if (s.ended) { const paid = s.pay?.status === "paid"; pages[3] = { title: "Month end", rows: s.pay ? [{ what: `${s.count} weather days` }, { what: "My bill", sen: (s.pay.sen / 100).toFixed(2) }, ...(paid ? [{ what: "Card fee", sen: (s.pay.fee_sen / 100).toFixed(2) }, ...(s.matched ? [{ what: "Sponsor added", sen: (s.matched / 100).toFixed(2), color: "#c2313b" }] : [])] : []), { what: "" }, { what: "Most went to" }, ...s.closed.animals.slice(0, 3).map(a => ({ what: a.name, sen: whole(a.sen) }))] : [{ what: "Nothing to pay" }] }; }
  const wrote = stepped && s.last?.sen, n = rows.length - 1; look.ledger.setCity(slug(p.city)); look.ledger.weather(s.ended ? "end" : s.last ? SKY[s.last.verdict] : "calm", s.last?.rain_mm); look.ledger.coins(Math.floor(s.billed / 100), Math.floor(s.matched / 100));
  const stamp = s.pay && s.ended && (s.pay.status === "paid" ? { word: "TELAH DIBAYAR", small: `Paid, ${day(s.pay.tried_on, { day: "numeric", month: "short", year: "numeric" })}`, good: true } : { word: "GAGAL", small: "Payment failed", good: false });
  if (stamp && !stepped) pages[3].stamp = stamp; look.ledger.write(pages, { open: s.ended || over ? 1 : 0, fresh: wrote && !s.ended ? { page: n < MAX_ROWS ? 1 : 2, row: n % MAX_ROWS } : null }); if (stamp && stepped) look.ledger.stamp(stamp);
}

const POT = 60000, JAR = { pot: "in the sponsor's pot", month: "billed, not yet paid", animals: "to the animals so far", reserve: "in the reserve" };
function showMoney(stepped) {
  const a = pub.accounts, animals = Object.entries(a).filter(([k]) => k.startsWith("animal:")).reduce((t, [, v]) => t + v, 0), open = (a.owed || 0) + (a.held || 0), last = pub.months[0], s = view(), closed = last && last.month === pub.complete_to.slice(0, 7);
  const cap = Math.max(140000, open, animals / Math.max(1, pub.months.length)), sums = { pot: a.pot, month: open, animals, reserve: a.reserve || 0 };
  $("money-title").textContent = closed ? `${onlyMonth(last.month)} put ${whole(last.paid)} into the bowls` : `${whole(pub.month.pledged)} pledged so far in ${onlyMonth(pub.month.month)}`;
  $("money-text").textContent = (svc?.live ? `This is the shared record: ${pub.people} ${pub.people === 1 ? "person" : "people"} and ${pub.testers} test pledges we added so there is something to see. ` : `Your pledge sits beside ${pub.testers} test pledges from all six cities. `) + (closed ? `Rescuers were promised ${whole(last.promised)}, plus the ${whole(last.matched)} the sponsor added on storm days. ${last.to_reserve >= 0 ? `Pledges came to more after card fees, so ${whole(last.to_reserve)} went into the reserve.` : `Pledges fell short after card fees, so the reserve added ${whole(-last.to_reserve)}.`}` : "At month end the payments are taken and the animals are paid.");
  Object.keys(JAR).forEach((k, i) => { const d = $("jar-labels").children[i]; d.firstChild.textContent = whole(sums[k]); d.lastChild.textContent = JAR[k]; });
  look.jars?.show({ pot: a.pot / POT, month: open / cap, animals: animals / (cap * Math.max(1, pub.months.length)), reserve: (a.reserve || 0) / POT, promise: 0, sponsorShare: open ? (a.held || 0) / open : .2, donors: pub.people + pub.testers, moved: stepped ? { pledged: !closed && s.last?.sen, matched: !closed && s.last?.match_sen, end: closed ? last.to_reserve || 1 : 0 } : null });
}

/* ---------- the record ---------- */
const NAMES = { owed: "Promised", bank: "Bank", unpaid: "Unpaid", pot: "Sponsor's pot", held: "Set aside", reserve: "Reserve", fees: "Card fees", outside: "Opening money" }, KIND = { bill: "Weather day", match: "Sponsor doubles it", paid: "Payment", failed: "Payment failed", fee: "Card fee", release: "Sponsor's money released", return: "Sponsor's money returned", animal: "To an animal", reserve: "Reserve", late: "Late payment", seed: "Opening money" };
const nameOf = a => a.startsWith("donor:") ? (a.slice(6) === who?.id ? "You" : `Pledge ${a.slice(6)}`) : a.startsWith("animal:") ? pub.animals.find(x => x.id === a.slice(7))?.name : NAMES[a] ?? a;
async function showRecord(stepped) {
  const month = pub.complete_to.slice(0, 7), next = await svc.ask("GET", "record/" + month); rec = next; bent = null; const end = rec.days.length - 1; at = end;
  $("day-of").replaceChildren(...rec.days.map((d, i) => new Option(day(d.date, { weekday: "short", day: "numeric", month: "long" }), i))); hang({ jump: !stepped }); showDay(); if (!playing) $("found").textContent = ""; $("bend").textContent = "Change one number"; look.line?.snap(-1);
}
const list = (days, seals) => days.map((d, i) => ({ label: short(d.date), seal: seals ? seals[i] : d.seal, total: whole(d.lines.filter(l => l.kind === "bill").reduce((t, l) => t + l.sen, 0)), lines: `${d.lines.length} line${d.lines.length === 1 ? "" : "s"}` }));
const hang = o => look.line?.show(bent ? list(bent.days, bent.seals) : list(rec.days), o);
function showDay() {
  const d = (bent?.days ?? rec.days)[at]; if (!d) return; const seal = bent ? bent.seals[at] : d.seal, off = seal !== rec.days[at].seal; $("day-of").value = at; $("prev").disabled = at === 0; $("later").disabled = at === rec.days.length - 1; look.line?.pick(at);
  const x = $("flower").getContext("2d"); x.clearRect(0, 0, 440, 440); batik(x, seal, 220, 220, 212, off); $("seal").textContent = off ? `Worked out now: ${seal.slice(0, 16)}… The record says ${rec.days[at].seal.slice(0, 16)}…` : `Seal ${seal.slice(0, 32)}…`;
  const mine = l => l.ref.includes(`:${who?.id}:`), rows = [...d.lines].sort((a, b) => mine(b) - mine(a)).map(l => el("tr", { className: bent?.ref === l.ref ? "bent" : mine(l) ? "me" : "" }, el("td", { textContent: KIND[l.kind] ?? l.kind }), el("td", { textContent: nameOf(l.src) }), el("td", { textContent: nameOf(l.dst) }), el("td", { textContent: rm(l.sen, 2) })));
  if (bent?.ref && at === bent.day) rows.sort((a, b) => (b.className === "bent") - (a.className === "bent")); $("slip-lines").replaceChildren(...rows.length ? rows : [el("tr", {}, el("td", { colSpan: 4, textContent: "A quiet day in every city. The seal still covers the weather and the day before." }))]);
}
async function check() {
  if (!rec) return;
  const days = bent?.days ?? rec.days, seals = await workOut(days, rec.previous), i = days.findIndex((d, k) => rec.days[k].seal !== seals[k]); look.line?.check(); if (!still.matches) await wait(Math.min(1900, days.length * 60));
  let text = i < 0 ? `${days.length === 1 ? "The one day here fits" : `All ${days.length} days fit`}. Your browser worked every seal out again from ${days.reduce((t, d) => t + d.lines.length, 0).toLocaleString("en-MY")} lines.` : `The record breaks on ${short(days[i].date)}. No seal from that day on can be right.`;
  if (i < 0 && svc.live) text += await outside(days); $("found").textContent = text;
}
/** The nightly job keeps its own copy of the seals on GitHub. */
async function outside(days) { try { const r = await fetch("data/record.csv", { cache: "no-store" }); if (!r.ok) return ""; const copy = new Map((await r.text()).trim().split("\n").slice(1).map(l => l.split(",")).map(l => [l[0], l[2]])), both = days.filter(d => copy.has(d.date)); if (!both.length) return ""; const odd = both.find(d => copy.get(d.date) !== d.seal); return odd ? ` But ${short(odd.date)} differs from the copy kept on GitHub.` : both.length === days.length ? " They also match the copy kept on GitHub." : ` The copy kept on GitHub has ${both.length} of them so far, and ${both.length === 1 ? "it matches" : "they match"}.`; } catch { return ""; } }
async function bend() {
  if (!rec) return;
  if (bent) { bent = null; hang({ end: false }); look.line?.snap(-1); showDay(); $("bend").textContent = "Change one number"; $("found").textContent = "Put back. Every seal fits again."; return; }
  let i = rec.days.findIndex((d, k) => k >= Math.floor(rec.days.length / 4) && d.lines.some(l => l.kind === "bill")); if (i < 0) i = rec.days.findIndex(d => d.lines.length); if (i < 0) { $("found").textContent = "There is no line to change yet."; return; }
  const days = structuredClone(rec.days), l = days[i].lines.find(l => l.ref.includes(`:${who?.id}:`)) ?? days[i].lines.find(l => l.kind === "bill") ?? days[i].lines[0], was = l.sen; l.sen += 1; bent = { days, seals: await workOut(days, rec.previous), day: i, ref: l.ref }; at = i;
  hang({ end: false }); showDay(); look.line?.snap(i); $("bend").textContent = "Put it back"; const n = days.length - i; $("found").textContent = `One amount on ${short(days[i].date)} went from ${rm(was, 2)} to ${rm(l.sen, 2)}, on your screen only. ${n === 1 ? "That day's seal no longer fits." : `That day's seal and the ${n - 1} after it no longer fit.`}`;
}

/* ---------- playing a practice month ---------- */
async function step() { if (busy || !await (busy = true, svc.next())) { busy = false; return false; } await refresh(true); busy = false; return true; }
async function play() {
  if (playing) { playing = false; showMine(); return; } playing = true; showMine();
  do { const t = performance.now(); if (!await step()) break; const s = view(); if (s.ended) break; await wait(Math.max(60, (still.matches ? 250 : s.last?.sen ? 900 : 480) - (performance.now() - t))); } while (playing);
  playing = false; showMine(); if (view().ended && innerWidth < 820 && !still.matches) await wait(2600); if (view().ended && innerWidth < 820 && !playing) $("after").scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "nearest" });
}
async function change(body, done, path = "") { try { await svc.ask(path ? "POST" : "PATCH", `pledges/${who.id}${path}`, body, who.key); await refresh(); $("changed").textContent = done; } catch (e) { $("changed").textContent = e.message; } }

/* ---------- pictures: each loads when it is near ---------- */
const nearby = (e, load) => new IntersectionObserver((es, o) => { if (es.some(x => x.isIntersecting)) { o.disconnect(); load().catch(err => { console.error(err); e.closest(".view")?.setAttribute("hidden", ""); }); } }, { rootMargin: "700px" }).observe(e);
async function counter() {
  try {
    const { makeLedger } = await import("./look/ledger.js"); look.ledger = await makeLedger($("ledger"), "./", { city: slug(me ? me.pledge.city : $("city").value), place: (w, h) => { if (innerWidth <= 820) return { x: 0, y: 0, w, h }; const r = $("panel").getBoundingClientRect(), x = r.right; return { x: x - 10, y: 0, w: w - x + 10, h }; } });
    await look.ledger.setCity(slug(me ? me.pledge.city : $("city").value)); me ? showBook(false) : quote(); look.ledger.settle(); $("ledger").classList.add("ready");
  } catch (e) { console.error(e); }                 // no 3D: the panel says everything in words
}
function lower() {
  nearby($("jars"), async () => { const { makeJars } = await import("./look/jars.js"), box = $("jar-labels"); look.jars = await makeJars($("jars"), "./", { onPlace: p => [...box.children].forEach((d, i) => { const half = d.offsetWidth / 2 + 4; d.style.transform = `translate(${Math.max(half, Math.min(box.clientWidth - half, p.jars[i][0])).toFixed(1)}px,${p.jars[i][1].toFixed(1)}px) translateX(-50%)`; }) }); $("jar-labels").classList.add("placed"); showMoney(false); });
  nearby($("line"), async () => { const { makeLine } = await import("./look/line.js"); look.line = await makeLine($("line"), "./", { onPick: i => { at = i; showDay(); } }); hang({ jump: true }); look.line.pick(at); });
}

/* ---------- start ---------- */
async function start() {
  const get = async n => { const r = await fetch(`data/${n}.json`); if (!r.ok) throw new Error(`${n}.json: ${r.status}`); return r.json(); }, [prices, days, link] = await Promise.all([get("prices"), get("days"), connect()]);
  data = { prices: prices.prices, days: days.days }; shared = link; const months = Object.keys(data.prices.Kuching).slice(1).filter(m => `${m}-${daysIn(m)}` <= days.data_to).reverse(), old = store.get();
  $("city").append(...Object.keys(data.prices).map(c => new Option(c, c))); $("month").append(...months.map(m => new Option(monthName(m), m))); $("city").value = data.prices[old.last?.city] ? old.last.city : "Kuala Lumpur"; $("month").value = months.includes(old.last?.month) ? old.last.month : months[0]; if (old.last?.limit_sen) $("limit").value = old.last.limit_sen / 100;
  $("jar-labels").append(...Array.from({ length: 4 }, () => el("div", {}, el("b"), el("span")))); $("month-label").hidden = !!shared; if (shared) $("month-label").parentNode.style.gridTemplateColumns = "1fr";
  $("mode").textContent = shared ? "This page is connected to the shared record. It bills one day at a time, the morning after." : "Right now this page runs a practice copy: the real service, its database and its record, all inside your browser. Nothing you do here is sent anywhere.";
  // a private link opens that pledge, then leaves the address bar so it isn't shared by accident
  const m = location.hash.match(/^#pledge-([a-z0-9]{6})-([a-z0-9]{26})$/); if (m) { history.replaceState(null, "", location.pathname); store.set({ mine: { id: m[1], key: m[2] } }); }
  svc = shared; if (shared) { pub = await shared.ask("GET", "book"); const mine = store.get().mine; if (mine) try { who = mine; await refresh(); swap(true); } catch { who = null; } }
  if (!me) quote(); wire(); const book3d = counter();
  if (!shared) {               // the book comes first; the practice database loads behind it, or as soon as someone makes a pledge
    await Promise.race([book3d, wait(6000)]); const p = await practice(data, $("month").value), totals = await p.ask("GET", "book"); while (busy) await wait(100); if (!who) { svc = p; pub = totals; }
  }
  if (!me) { showMoney(false); await showRecord(false); } lower();
}

function wire() {
  $("make").onsubmit = make; for (const id of ["city", "limit", "month"]) $(id).oninput = quote;
  $("go").onclick = play; $("next").onclick = step; $("check").onclick = check; $("bend").onclick = bend; $("day-of").onchange = e => { at = +e.target.value; showDay(); }; $("prev").onclick = () => { at--; showDay(); }; $("later").onclick = () => { at++; showDay(); };
  $("new-limit").oninput = e => { $("new-limit-out").textContent = "RM" + e.target.value; slide(e.target); }; $("new-limit").onchange = e => change({ limit_sen: e.target.value * 100 }, `Your limit is now RM${e.target.value}.`);
  $("pause").onclick = () => me.pledge.status === "paused" ? change({ status: "on" }, "The pledge is running again.") : change({ status: "paused" }, "Paused. Nothing is added until you start it again."); $("stop").onclick = () => change({ status: "stopped" }, "");
  $("fix").onclick = async () => { await change({ method: "works" }, ""); await change({}, "", "/pay"); if (me.payments.every(p => p.status === "paid")) look.ledger?.cheer(); };
  $("again").onclick = async () => { playing = false; me = null; who = null; swap(false); quote(); $("city").focus({ preventScroll: true }); scrollTo({ top: 0 }); if (!shared) { svc = await practice(data, $("month").value); pub = await svc.ask("GET", "book"); showMoney(false); await showRecord(false); } };
  $("copy").onclick = async () => { const url = `${location.origin}${location.pathname}#pledge-${who.id}-${who.key}`; try { await navigator.clipboard.writeText(url); $("copied").textContent = "Copied. Keep it somewhere safe."; } catch { $("copied").replaceChildren(el("a", { href: url, textContent: "Right-click to copy this link" })); } };
  $("rehearse").onclick = async () => { const p = me.pledge, m = Object.keys(data.prices[p.city]).filter(x => `${x}-${daysIn(x)}` <= pub.complete_to).at(-1); $("rehearse").disabled = true; try { svc = await practice(data, m); const made = await svc.ask("POST", "pledges", { city: p.city, limit_sen: p.limit_sen, method: p.method }); who = { id: made.id, key: made.key }; await refresh(); swap(true); } finally { $("rehearse").disabled = false; } };
}
start().catch(e => { console.error(e); $("quote").textContent = "The page didn't load fully. Reload it to try again."; });
