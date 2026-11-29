// Builds the README worked example. Made-up people and places only.
import type { DecideInput } from "../src/index.js";
import { H, T0, member, pitch, place, plan as basePlan, vote } from "./fixtures.js";

export { answerTime, decide, timeOptions } from "../src/index.js";

export function plan() {
  const members = [
    member("amani", { taste: { rooftop: 1, nyama_choma: 0.6 }, budget: { usual: 1500, cap: 2500 } }),
    member("brian", { taste: { rooftop: 0.4, sushi: 0.8 }, diets: ["halal"] }),
    member("chebet", { taste: { nyama_choma: 1 }, diets: ["vegetarian"], allergies: ["peanut"] }),
  ];
  const places = [
    place("rooftop", {
      name: "Kilimani Rooftop",
      tags: ["rooftop"],
      pricePerHead: 1800,
      diets: { halal: true, vegetarian: true },
      allergenSafe: { peanut: true },
      bookability: "whatsapp_fast",
      travelMinutes: { amani: 15, brian: 25, chebet: 30 },
      quality: { rating: 4.4, count: 30 },
    }),
    place("grill", {
      name: "Ngong Road Grill",
      tags: ["nyama_choma"],
      pricePerHead: 1200,
      diets: { halal: true, vegetarian: false },
      travelMinutes: { amani: 20, brian: 10, chebet: 35 },
    }),
    place("sushi", {
      name: "Sushi Bar",
      tags: ["sushi"],
      pricePerHead: 3500,
      diets: { halal: true, vegetarian: true },
      allergenSafe: { peanut: true },
      travelMinutes: { amani: 10, brian: 10, chebet: 50 },
    }),
  ];
  const p = basePlan(["amani", "brian", "chebet"]);
  const input: DecideInput = {
    plan: p,
    members,
    places,
    pitches: [pitch("rooftop", "amani"), pitch("grill", "brian"), pitch("sushi", "concierge")],
    votes: [
      vote("amani", "rooftop", "love"),
      vote("brian", "rooftop", "yes"),
      vote("chebet", "rooftop", "yes"),
      vote("amani", "grill", "yes"),
      vote("brian", "grill", "love"),
      vote("brian", "sushi", "yes"),
    ],
    now: T0 - 2 * H,
  };
  return { input, plan: p, T0, H };
}
