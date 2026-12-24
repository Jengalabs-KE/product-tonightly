/**
 * People you can add to a Plan: your Crews and the people from your recent plans who follow you (the
 * API lets an organiser add only people who share a Crew with them or follow them). Contacts are
 * matched by hash only, once B09 adds a route for it.
 */
import type { Client } from "@tonightly/contracts";
import * as Contacts from "expo-contacts";
import * as Crypto from "expo-crypto";
import { hasRoute } from "@/src/shell/api";
import { hashNumbers, MATCH_BATCH, type Hasher } from "../logic/contacts";

export interface Candidate {
  userId: string;
  name: string;
  from: string;
}

/** Crew members and people from your last few plans, minus you and anyone already in. */
export async function candidates(api: Client, myId: string, exclude: ReadonlySet<string>, recentPlans = 5): Promise<Candidate[]> {
  const out = new Map<string, Candidate>();
  const add = (userId: string, name: string | null, from: string) => {
    if (userId === myId || exclude.has(userId) || out.has(userId)) return;
    out.set(userId, { userId, name: name?.trim() || "Friend", from });
  };
  const { crews } = await api.call("listCrews").catch(() => ({ crews: [] as Array<{ id: string; name: string }> }));
  const crewDetails = await Promise.all(crews.slice(0, 6).map((c) => api.call("getCrew", { params: { crewId: c.id } }).then((r) => r.crew).catch(() => null)));
  for (const c of crewDetails) if (c) for (const m of c.members) add(m.userId, m.firstName, c.name);
  const { users } = await api.call("listFollowers").catch(() => ({ users: [] as Array<{ id: string }> }));
  const followers = new Set(users.map((u) => u.id));
  const { plans } = await api.call("listPlans", {}).catch(() => ({ plans: [] as Array<{ id: string }> }));
  const recent = await Promise.all(plans.slice(0, recentPlans).map((p) => api.call("getPlan", { params: { planId: p.id } }).then((r) => r.plan).catch(() => null)));
  for (const p of recent) if (p) for (const m of p.members) if (m.kind === "member" && followers.has(m.userId)) add(m.userId, m.firstName, "A recent plan");
  return [...out.values()];
}

export const phoneHasher: Hasher = {
  sha256Hex: (t) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, t),
};

/** Reads every number in the phone's contacts. Names and other details never leave this function. */
export async function readContactNumbers(): Promise<string[] | null> {
  const p = await Contacts.requestPermissionsAsync();
  if (!p.granted) return null;
  const r = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  const nums: string[] = [];
  for (const c of r.data) for (const n of c.phoneNumbers ?? []) if (n.number) nums.push(n.number);
  return nums;
}

export type MatchOutcome = { kind: "matched"; people: Candidate[] } | { kind: "not_ready"; hashed: number } | { kind: "denied" };

/**
 * Hashes the numbers on the phone and asks the API which belong to Plansy users. The route does not
 * exist yet (request to B09: `matchContacts`, POST /me/contacts/match, SHA-256 hashes in, matched
 * people out, nothing else kept); until then we hash, send nothing, and say so.
 */
export async function matchContacts(api: Client, read: () => Promise<string[] | null> = readContactNumbers, hasher: Hasher = phoneHasher): Promise<MatchOutcome> {
  const numbers = await read();
  if (!numbers) return { kind: "denied" };
  const hashes = await hashNumbers(numbers, hasher);
  const route = "matchContacts";
  if (!hasRoute(route)) return { kind: "not_ready", hashed: hashes.length };
  const people: Candidate[] = [];
  for (let i = 0; i < hashes.length; i += MATCH_BATCH) {
    const r = (await (api as unknown as { call: (n: string, req: unknown) => Promise<{ people: Array<{ userId: string; firstName: string | null }> }> }).call(route, { body: { hashes: hashes.slice(i, i + MATCH_BATCH) } }));
    for (const p of r.people) people.push({ userId: p.userId, name: p.firstName ?? "Friend", from: "Your contacts" });
  }
  return { kind: "matched", people };
}
