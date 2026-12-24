// The app screens in the posts, drawn from the app's own words. They are drawings in brand v2
// colours, not screenshots. Each word is checked against the code by brand/social/check.py
// ("app_words" in docs/marketing/posts/posts.json).
import { c, icon, logo } from "./theme.mjs";

const cover = (w) => `<span class="cover" style="width:${w}px"></span>`;
const tile = (name) => `<span class="tile">${icon(name, 28)}</span>`;
const place = (ic, name, sub, right = "") => `<div class="row">${tile(ic)}<div class="grow"><p class="label">${name}</p><p class="sub">${sub}</p></div>${right}</div>`;
const card = (inner, style = "") => `<div class="card" style="${style}">${inner}</div>`;
const btn = (label, cls = "") => `<div class="btn ${cls}">${label}</div>`;
const chip = (label, on) => `<span class="chip${on ? " on" : ""}">${label}</span>`;
const ksh = (n) => `KSh ${n.toLocaleString("en-US")}`;

export function makePanels({ people, places, plan_date, bill_ksh }) {
  const [giraffe, mango, kettle] = places;
  const [organiser, ...crew] = people;
  const d = new Date(`${plan_date}T12:00:00Z`);
  const fmt = (o) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(d);
  const longDay = fmt({ weekday: "long" });
  if (longDay !== "Friday") throw new Error("plan_date must be a Friday: the captions say Friday");
  const dayText = `${fmt({ weekday: "short" })} ${d.getUTCDate()} ${fmt({ month: "short" })}`;
  const share = Math.ceil(bill_ksh / people.length);
  const faces = `<div class="row" style="gap:0">${people.slice(0, 5).map((p) => `<span class="face">${p[0]}</span>`).join("")}<span class="face more">+${people.length - 5}</span></div>`;

  return {
    pitchSearch: () => card(`<p class="t2">Pitch a spot</p>
      <div class="field" style="box-shadow:inset 0 0 0 2px ${c.cobalt}">${icon("magnifying-glass", 22)}<span>Mango Steps</span></div>
      ${place("park", mango, "Food · KSh 1,800 a head")}${btn(`${icon("plus", 20)} Pitch`)}`),
    pitchPool: () => card(`<p class="sec">Pitched so far · 3</p>
      ${place("fork-knife", giraffe, "Pitched by you")}${place("park", mango, `Pitched by ${crew[0]}`)}${place("coffee", kettle, `Pitched by ${crew[1]}`)}
      ${btn("Go to the Huddle")}`),
    invite: () => card(`<p class="sec">Preview in WhatsApp</p>
      <div class="bubble">${organiser} started a plan: Dinner, ${longDay} 7:30 – 10pm. Say if you're in and vote: ${cover(150)} Or open Plansy and enter the code ${cover(64)}.</div>
      ${btn("Share on WhatsApp", "green")}`),
    occasions: () => card(`<p class="t2">What's the occasion?</p><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${
      [["fork-knife", "Dinner"], ["sun-horizon", "Brunch"], ["star-fill", "Birthday"], ["users-three", "Team"], ["fork-knife", "Lunch"], ["coffee", "Coffee"]]
        .map(([i, l]) => `<div style="display:grid;justify-items:center;gap:6px;padding:16px 0 14px;border-radius:16px;font-weight:600;font-size:16px;${l === "Birthday" ? `background:${c.cobalt};color:${c.white}` : `background:${c.cloud}`}">${icon(i, 30)}<span>${l}</span></div>`).join("")}</div>`),
    guestHero: () => `<div class="card" style="padding:0;gap:0;overflow:hidden">
      <div style="background:linear-gradient(180deg,${c.night2},${c.ink});color:${c.white};padding:20px;display:grid;gap:4px">
        <div class="row" style="justify-content:space-between;margin-bottom:34px"><span class="wordmark" style="height:30px">${logo.white}</span><span style="font-size:15px">No app needed</span></div>
        <p style="font-size:16px;color:${c.grey200}">${organiser}'s plan</p><p style="font-weight:700;font-size:28px;line-height:34px">Dinner, ${longDay} 7:30pm</p><p style="font-size:16px;color:${c.grey200}">4 in so far</p></div>
      <div style="padding:18px;display:grid;gap:12px"><p class="label">Are you coming?</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${btn("I'm coming")}${btn("I can't make it", "soft")}</div></div></div>`,
    coming: () => `${card(`<p class="t2">Are you coming?</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${btn("I'm coming")}${btn("I can't make it", "soft")}</div>`)}
      ${card(`<p class="t2 row" style="gap:8px"><span style="color:${c.success};display:flex">${icon("check-circle-fill", 28)}</span>You're coming</p>${btn("I can't make it", "plain")}`)}`,
    reminder: () => card(`${btn("Remind them to vote", "soft")}
      <div class="bubble">Quick reminder: we still need your vote for Dinner on ${longDay} 7:30 – 10pm. It takes a minute: ${cover(150)}</div>`),
    huddle: () => card(`<div class="row" style="justify-content:space-between"><p class="t2">Huddle</p><p class="sub">5 of 6 voted</p></div>
      ${place("fork-knife", giraffe, "Food · KSh 2,000 a head")}
      <p style="font-weight:700;font-size:24px;line-height:32px">3 In · 1 Maybe · 1 Pass</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px"><span class="btn green">In</span><span class="btn soft">Maybe</span><span class="btn soft">Pass</span></div>`),
    hideVotes: () => card(`<p class="sec">Who's coming</p><div class="row" style="align-items:flex-start;gap:16px"><div class="grow" style="display:grid;gap:8px"><p class="t2">Hide votes until the vote closes</p><p style="color:${c.ink2}">The crew sees no counts until the vote closes. You see them once you've voted.</p></div><span class="switch"></span></div>`),
    winner: () => card(`<div class="row" style="align-items:flex-start">${tile("fork-knife")}<div class="grow"><p class="t2">${giraffe}</p><p class="sub">${dayText} · 8 – 10pm<br>Food · KSh 2,000 a head</p></div></div>
      <div class="row" style="justify-content:space-between">${faces}<p class="sub">3 In · 1 Maybe · 1 Pass</p></div>
      ${["Most liked", "Fair travel for all"].map((r) => `<p class="row" style="gap:8px"><span style="color:${c.success};display:flex">${icon("check-circle-fill", 24)}</span>${r}</p>`).join("")}`),
    bookingMessage: () => card(`<p class="sec">From you to ${giraffe}</p>
      <div class="bubble">Hi, I'd like to book a table for 6 on ${dayText} at 8:00pm (8 – 10pm works), name ${organiser}. A quiet table, please. Do you have space?</div>${btn("Message them on WhatsApp", "green")}`),
    bookingDetails: () => card(`<p class="sec">The details</p><div class="chips">${chip("8:00pm", true)}${chip("8:15pm")}${chip("8:30pm")}</div>
      <div class="row"><p class="label grow">Party size</p><span class="btn soft sm">${icon("minus", 18)}</span><span class="label">6</span><span class="btn soft sm">${icon("plus", 18)}</span></div>
      ${[["Name on the booking", organiser], ["Notes for the venue (optional)", "A quiet table, please"]].map(([l, v]) => `<div style="display:grid;gap:5px"><p class="sub">${l}</p><div class="field" style="min-height:42px">${v}</div></div>`).join("")}`, "gap:11px;padding:16px 18px"),
    whoPaid: () => card(`<p class="t2">Square up</p><p class="sec">Who paid the bill?</p><div class="chips">${chip("I did", true)}${crew.map((p) => chip(p)).join("")}</div>
      <p class="sub">Nobody pays through Plansy.</p>`),
    howToSplit: () => card(`<p class="sec">How to split</p><div style="display:grid;grid-template-columns:repeat(3,1fr);background:${c.cloud};border-radius:12px;padding:4px;text-align:center;font-weight:600">${
      ["Even", "By item", "Custom"].map((l, i) => `<span style="padding:11px 0;border-radius:9px;${i ? "" : `background:${c.white};box-shadow:0 1px 4px #17181C24`}">${l}</span>`).join("")}</div>
      <p class="sub">Bill total (KSh)</p><div class="field" style="font-weight:700;font-size:24px;min-height:58px">${bill_ksh.toLocaleString("en-US")}</div>`),
    whoPaysWhat: () => card(`<p class="sec">Who pays what</p><div>${["You (paid the bill)", ...crew].map((p, i) => `<div class="row ${i ? "line" : ""}" style="min-height:39px"><span class="grow">${p}</span><span class="label">${ksh(share)}</span></div>`).join("")}</div>
      <p class="sub">Total ${ksh(bill_ksh)}. Rounded up to whole shillings, so the bill is never short.</p>`, "gap:6px"),
    homeSafe: () => card(`<p class="t2">Did you get home?</p><p style="color:${c.ink2}">Tap once and your crew sees you're home safe on the night card.</p>${btn("I'm home")}`),
  };
}
