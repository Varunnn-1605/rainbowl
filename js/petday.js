// The pet-day trial page. A donor adds a day, sees the reminder, then sees the day itself and gets a card.
// Nothing is billed, saved or sent. The only record is a few lines the tester can copy at the end.
import { GIFTS, longest, nextDay, words, billWith } from "./petday-rules.js";
import { makeTogether } from "./look/together.js";
import { sha256 } from "../service/src/seal.js";

const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const rm = (sen, d = sen % 100 ? 2 : 0) => "RM" + (sen / 100).toLocaleString("en-MY", { minimumFractionDigits: d, maximumFractionDigits: d }), long = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }), short = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`, wait = ms => new Promise(r => setTimeout(r, ms)), still = matchMedia("(prefers-reduced-motion:reduce)");
const SITE = "varunnn-1605.github.io/rainbowl", COATS = [["kaya", "Ginger cat", "#d9822b"], ["santan", "White cat", "#fbf8f0"], ["kicap", "Black cat", "#26211f"], ["roti", "Tan dog", "#c08a4a"], ["kopi", "Brown dog", "#5a3220"], ["onde", "Cream dog", "#ead9b8"]];
const FACE = { cat: ["M12 11l7 6a17 17 0 0110 0l7-6 1 14c0 7-6 12-13 12s-13-5-13-12z", ""], dog: ["M24 12c8 0 12 5 12 12 0 8-5 13-12 13s-12-5-12-13c0-7 4-12 12-12z", "M17 13c-6-2-9 2-9 8 0 5 1 10 4 10s4-5 4-9 1-6 1-9zM31 13c6-2 9 2 9 8 0 5-1 10-4 10s-4-5-4-9-1-6-1-9z"] };

let scene = null, plan = null, card = null, photo = null, busy = false; const done = { pet: "yes", on: "no" };
const show = step => { for (const id of ["add", "remind", "today", "done"]) $(id).hidden = id !== step; $(step).querySelector("[tabindex]")?.focus({ preventScroll: true }); if (matchMedia("(max-width:820px)").matches && step !== "add") $("counter").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" }); };

/* ---------- the form ---------- */
$("coats").append(...COATS.map(([id, label, colour], i) => { const dark = id === "kicap" || id === "kopi", l = el("label", {}, el("input", { type: "radio", name: "coat", value: id, id: "coat-" + id, checked: !i })); l.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 48 48" aria-hidden="true">${FACE[label.endsWith("cat") ? "cat" : "dog"].map(d => `<path d="${d}" fill="${colour}" stroke-width="1.6" stroke-linejoin="round"/>`).join("")}<path d="M19.5 25v1M28.5 25v1M22.5 30.5h3l-1.5 1.4z" stroke="${dark ? "#f3d38a" : "#2b1d13"}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg><b>${label}</b>`); return l; }));
const amounts = (box, name) => $(box).append(...GIFTS.map(g => el("label", {}, el("input", { type: "radio", name, value: g, id: `${name}-${g}` }), el("span", { textContent: rm(g) })))); amounts("gifts", "gift"); amounts("gifts-2", "gift2");
const option = (value, textContent) => el("option", { value, textContent }), picked = name => document.querySelector(`input[name=${name}]:checked`)?.value;
$("d-month").append(option("", "Month"), ...Array.from({ length: 12 }, (_, i) => option(i + 1, new Date(Date.UTC(2000, i, 1)).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" })))); $("d-year").append(option("", "Year"), option("0", "Not sure"), ...Array.from({ length: 26 }, (_, i) => option(now.getFullYear() - i, now.getFullYear() - i)));
function fillDays() { const n = longest(+$("d-month").value || 1), was = Math.min(+$("d-day").value, n); $("d-day").replaceChildren(option("", "Day"), ...Array.from({ length: n }, (_, i) => option(i + 1, i + 1))); $("d-day").value = was || ""; } fillDays();
const petName = () => $("pet-name").value.trim().replace(/\s+/g, " "), friendOf = (coat, name) => coat === "santan" || name.toLowerCase() === "santan" ? ["kopi", "Kopi"] : ["santan", "Santan"];
let typed; function dress() { clearTimeout(typed); typed = setTimeout(async () => { if (!scene) return; const n = petName(), [who, friend] = friendOf(picked("coat"), n); scene.name(0, n || "Your pet"); scene.name(1, friend); await Promise.all([scene.seat(0, picked("coat")), scene.seat(1, who)]); }, 160); }
$("pet-name").addEventListener("input", dress); $("coats").addEventListener("change", dress); $("d-month").addEventListener("change", fillDays); $("add").addEventListener("input", () => { $("problem").textContent = ""; });

$("add").addEventListener("submit", e => {
  e.preventDefault(); const name = petName(), day = +$("d-day").value, month = +$("d-month").value, year = $("d-year").value, gift = +picked("gift"); let say = "", at;
  if (!name) [say, at] = ["Type your pet's name.", "pet-name"]; else if (!day) [say, at] = ["Pick the day.", "d-day"]; else if (!month) [say, at] = ["Pick the month.", "d-month"]; else if (!year) [say, at] = ["Pick the year, or “Not sure”.", "d-year"]; else if (!gift) [say, at] = ["Pick a gift.", "gift-500"];
  const next = say ? null : nextDay({ day, month, year: +year || null }, today); if (next?.error) [say, at] = [next.error, "d-year"];
  if (say) { $("problem").textContent = say; $(at).focus(); return; }
  const [who, friend] = friendOf(picked("coat"), name); plan = { name, gift, coat: picked("coat"), who, friend, occasion: picked("occasion"), ...next }; plan.words = words(name, plan.occasion, plan.years, friend);
  Object.assign(done, { on: "yes", gift: rm(gift), day: plan.occasion === "birthday" ? "birthday" : "day they came home" }); remind(); print();
});
const print = async () => scene?.print(await sha256(plan.name + plan.date));      // the bunting carries a flower of this pet's own

/* ---------- a week before ---------- */
function remind() {
  const p = plan; $("r-when").textContent = p.soon ? "Today, because it's less than a week away" : long(p.remind); $("r-title").textContent = `${p.name}'s day is on`; $("r-lead").textContent = p.soon ? "This is the message you'd get straight away:" : "A week before, you'd get this message:";
  bubble(); $("other").hidden = true; $("change-it").setAttribute("aria-expanded", "false"); show("remind");
}
const bubble = () => { const p = plan; $("bubble").textContent = `${p.words.ahead(short(p.date))} ${rm(p.gift)} goes to ${p.friend}, whose bowl is the lowest. Keep it, change it or skip this year?`; };
$("change-it").addEventListener("click", () => { const open = $("other").hidden; $("other").hidden = !open; $("change-it").setAttribute("aria-expanded", open); if (open) { $("gift2-" + plan.gift).checked = true; $("gift2-" + plan.gift).focus(); } });
$("gifts-2").addEventListener("change", () => { plan.gift = +picked("gift2"); done.changed = rm(plan.gift); bubble(); bill(); });
$("skip").addEventListener("click", () => { done.reminder = "skipped"; finish("Skipped this year", `Nothing is added to your bill. We'd ask again a week before ${plan.name}'s next day.`); });
$("died").addEventListener("click", () => { done.reminder = "ended"; finish(`We're sorry about ${plan.name}`, "The reminders have stopped and nothing will be added. There's nothing else you need to do.", false); });

/* ---------- the day ---------- */
$("keep").addEventListener("click", async () => {
  if (busy) return; busy = true; const p = plan; done.reminder = done.changed ? `kept, changed to ${done.changed}` : "kept"; $("t-when").textContent = long(p.date); $("t-title").textContent = p.words.title; $("t-news").textContent = `${rm(p.gift)} joins this month's bill. Once that's paid, it buys food for ${p.friend}.`; $("card-part").hidden = true; show("today"); bill();
  if (scene) { scene.day(true); for (let i = 0; i < 40 && scene.hung < .9; i++) await wait(100); await Promise.race([scene.pour({ 500: .5, 1000: .75, 2000: 1, 5000: 1 }[p.gift]), wait(9000)]); await wait(still.matches ? 0 : 700); scene.pose(); await wait(still.matches ? 0 : 900); await draw(); }      // the bunting drops, the bowl fills, then the picture is taken
  $("card-part").hidden = !card; answers(); busy = false;
});

/* ---------- the card ---------- */
const W = 1080, H = 1350, PIC = 930;
function wrap(x, text, width) { const lines = []; let line = ""; for (const w of text.split(" ")) { const t = line ? line + " " + w : w; if (x.measureText(t).width > width && line) { lines.push(line); line = w; } else line = t; } return [...lines, line]; }
async function draw() {
  await Promise.all(["90px Rakkas", "600 34px Hanken"].map(f => document.fonts.load(f))); const c = el("canvas", { width: W, height: H }), x = c.getContext("2d"), p = plan; x.fillStyle = "#fbfaf4"; x.fillRect(0, 0, W, H); x.drawImage(scene.photograph(W, PIC), 0, 0);
  x.fillStyle = "#122a29"; x.textBaseline = "alphabetic"; let size = 88, lines; do { x.font = `${size}px Rakkas, serif`; lines = wrap(x, p.words.card, W - 120); size -= 4; } while (lines.length > 2 && size > 50); size += 4; const step = size * .98; let y = PIC + 40 + size * .78; if (lines.length === 1) y += 34; for (const l of lines) { x.fillText(l, 60, y); y += step; }
  x.font = "600 36px Hanken, sans-serif"; x.fillStyle = "#a11f2b"; x.fillText("Does your pet have a day?", 60, H - 104); x.font = "600 30px Hanken, sans-serif"; x.fillStyle = "#122a29"; x.textAlign = "right"; x.fillText(SITE, W - 60, H - 104); x.textAlign = "left";
  x.font = "400 25px Hanken, sans-serif"; x.fillStyle = "#3f5955"; x.fillText("A trial by RainBowl. The rescue animals are pretend and no real money moves.", 60, H - 52);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .92)); if (card) URL.revokeObjectURL(card.url); card = { blob, url: URL.createObjectURL(blob), file: new File([blob], `${p.name.replace(/[^\p{L}\p{N}]+/gu, "-")}-RainBowl.jpg`, { type: "image/jpeg" }) };
  $("card").onerror = () => { const r = new FileReader(); r.onload = () => { $("card").onerror = null; $("card").src = r.result; }; r.readAsDataURL(blob); }; $("card").src = card.url; $("card").alt = `${p.words.card}. A picture of the two of them beside their bowls.`; let can = false; try { can = !!navigator.canShare?.({ files: [card.file] }); } catch { /* not allowed here */ } $("share").hidden = !can; $("save").classList.toggle("main", !can); $("card-note").textContent = "";
}
const hold = "Press and hold the picture, or right-click it, to save or copy it.";
$("share").addEventListener("click", async () => { try { await navigator.share({ files: [card.file], text: `${plan.words.card}. Does your pet have a day? https://${SITE}/` }); done.card = "shared"; } catch (e) { if (e.name === "AbortError") done.card ??= "opened the share menu"; else $("card-note").textContent = "Sharing isn't allowed here. " + hold; } answers(); });
$("save").addEventListener("click", () => { el("a", { href: card.url, download: card.file.name }).click(); done.card = done.card === "shared" ? "shared and saved" : "saved"; $("card-note").textContent = "If nothing was saved: " + hold[0].toLowerCase() + hold.slice(1); answers(); });
$("photo").addEventListener("change", async () => { const f = $("photo").files[0]; if (!f || busy) return; busy = true; try { photo = await createImageBitmap(f, { imageOrientation: "from-image" }); scene.photo(photo); done.photo = "yes"; $("photo-label").textContent = "Another photo"; $("no-photo").hidden = false; await draw(); } catch { $("card-note").textContent = "That file couldn't be opened as a picture. Try a JPG or PNG."; } $("photo").value = ""; busy = false; answers(); });
$("no-photo").addEventListener("click", async () => { scene.photo(photo = null); $("no-photo").hidden = true; $("photo-label").textContent = "Use a real photo"; await draw(); });

/* ---------- the end, and what the tester did ---------- */
function finish(title, text, ask = true) { $("d-title").textContent = title; $("d-text").textContent = text; show("done"); answers(); $("answers").querySelector("fieldset").hidden = !ask; }
$("not-me").addEventListener("click", () => finish("That's fine", "Nothing is turned on. Your weather pledge would carry on as before."));
$("no-pet").addEventListener("click", () => { done.pet = "no"; finish("That's fine", "This one is for people with a pet of their own. Your answer still helps."); });
function answers() { $("answers").hidden = false; const d = done, real = picked("real"); $("report").value = ["RainBowl pet-day trial", `Has a pet: ${d.pet}`, `Turned it on: ${d.on}${d.on === "yes" ? `, ${d.gift}, ${d.day}` : ""}`, ...(d.reminder ? [`Reminder: ${d.reminder}`] : []), ...(d.reminder?.startsWith("kept") ? [`Card: ${d.card ?? "not shared or saved"}${d.photo ? ", with a real photo" : ""}`] : []), `If it were real: ${real ?? "not answered"}`].join("\n"); $("report").rows = $("report").value.split("\n").length; }
$("answers").addEventListener("change", answers);
$("copy-report").addEventListener("click", async () => { let ok = false; try { await navigator.clipboard.writeText($("report").value); ok = true; } catch { $("report").focus(); $("report").select(); try { ok = document.execCommand("copy"); } catch { /* blocked */ } } $("copied-report").textContent = ok ? "Copied. Now paste it into a message." : "The lines are selected. Copy them with your keyboard or the menu."; });
$("restart").addEventListener("click", () => location.reload());

/* ---------- the example bill ---------- */
function bill() {
  const weather = 1540, limit = 2000, gift = plan?.gift ?? 1000, b = billWith(weather, gift, limit), row = (a, c, cls = "") => el("tr", { className: cls }, el("td", { textContent: a }), el("td", { textContent: c })); $("b-limit").textContent = rm(limit);
  $("b-lines").replaceChildren(row("20 rainy or hot days", rm(weather, 2)), row(plan ? `${plan.name}'s day` : "Your pet's day", rm(gift, 2), "gift"), row("To pay", rm(b.total, 2), "sum"), row("of which card fee", rm(b.fee, 2), "fee"));
  $("how-fee").textContent = `One payment means one card fee: ${rm(b.fee, 2)} here. Paying for the weather and the gift separately would cost ${rm(b.apart, 2)}.`; $("how-most").textContent = `You set both numbers yourself, so you know the most a month can cost. In this example it's ${rm(limit)} plus ${rm(gift)}, or ${rm(b.most)}, and only in the month of your pet's day.`;
}
bill();

/* ---------- the picture ---------- */
const place = (w, h) => { if (matchMedia("(max-width:820px)").matches) return { x: 0, y: 0, w, h }; const r = $("panel").getBoundingClientRect(), c = $("pair").getBoundingClientRect(), x = r.right - c.left; return { x, y: 0, w: w - x, h }; };
try {
  scene = await makeTogether($("pair"), "./", { place }); const n = petName(), coat = picked("coat"), [who, friend] = friendOf(coat, n); scene.name(0, n || "Your pet"); scene.name(1, friend); scene.level(0, 1); scene.level(1, .06);
  await Promise.all([scene.seat(0, coat), scene.seat(1, who)]); scene.print(await sha256("RainBowl")); $("pair").classList.add("ready"); window.rainbowlScene = scene;
} catch (e) { console.error(e); $("pair").remove(); }
