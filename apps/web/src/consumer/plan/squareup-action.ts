"use server";
// Square up maths on the server, from @tonightly/payments (B23): whole shillings, shares always add
// up to the bill plus tip, ties in rounding go to the earliest person. No money moves here.
import { MoneyError, squareUp } from "@tonightly/payments";

export type SquareUpRequest = {
  mode: "even" | "custom";
  members: string[];
  totalShillings: number;
  tipPercent: number;
  fixed: Array<{ memberId: string; shillings: number }>;
};

export type SquareUpReply =
  | { ok: true; totalShillings: number; tipShillings: number; billShillings: number; lines: Array<{ memberId: string; share: number }> }
  | { ok: false; message: string };

const isInt = (n: unknown, min: number, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;

export async function calculateSquareUp(req: SquareUpRequest): Promise<SquareUpReply> {
  try {
    if (!req || typeof req !== "object" || (req.mode !== "even" && req.mode !== "custom")) return { ok: false, message: "Pick how to split." };
    if (!Array.isArray(req.members) || req.members.length < 1 || req.members.length > 40 || !req.members.every((m) => typeof m === "string" && m.length > 0 && m.length <= 64))
      return { ok: false, message: "Add at least one person." };
    if (new Set(req.members).size !== req.members.length) return { ok: false, message: "Each person once, please." };
    if (!isInt(req.totalShillings, 1, 10_000_000)) return { ok: false, message: "Enter the bill total in shillings." };
    if (!isInt(req.tipPercent, 0, 50)) return { ok: false, message: "A tip is between 0 and 50%." };
    if (req.fixed !== undefined && (!Array.isArray(req.fixed) || req.fixed.length > 40)) return { ok: false, message: "Too many set amounts." };
    const fixed = (req.fixed ?? []).filter(
      (f): f is { memberId: string; shillings: number } => !!f && typeof f === "object" && typeof f.memberId === "string" && req.members.includes(f.memberId) && isInt(f.shillings, 0, 10_000_000),
    );
    const common = { members: req.members, totalCents: req.totalShillings * 100, tip: req.tipPercent ? { kind: "percent" as const, percent: req.tipPercent } : { kind: "none" as const } };
    const r = req.mode === "even" ? squareUp({ mode: "even", ...common }) : squareUp({ mode: "custom", ...common, fixed });
    return { ok: true, totalShillings: r.totalShillings, tipShillings: r.tipShillings, billShillings: r.billShillings, lines: r.lines.map((l) => ({ memberId: l.memberId, share: l.share })) };
  } catch (e) {
    return { ok: false, message: e instanceof MoneyError ? e.message.replace(/^./, (c) => c.toUpperCase()) : "That didn't work on our side. Try again in a moment." };
  }
}
