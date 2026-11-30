// VERBATIM COPY of services/payments/src/squareup.ts (B23). Only the import path below differs:
// the app bundler cannot follow "./money.js" to a .ts file. __tests__/b23-copy.test.ts fails if the
// two drift apart. Change B23 first, then copy it here again. Request: make @tonightly/payments an app
// dependency (or teach Metro .js -> .ts) and delete this file.
/**
 * Square up: splitting a bill among the people at the table.
 *
 * Bill amounts come in cents (bills can show cents). Every share that comes
 * out is a whole number of shillings, and the shares always add up to the
 * bill total rounded up to the next shilling plus the tip, minus any
 * deposit credit. Nobody's share is ever made up.
 *
 * Modes (data model `square_ups.mode`): `even`, `custom`, `by_item`.
 */

import {
  MoneyError,
  allocateByWeight,
  assertCents,
  centsToShillingsUp,
  isWholeAmount,
  percentOfCents,
} from "../../../../../../../services/payments/src/money";

export const MAX_MEMBERS = 40;

export type Tip =
  | { kind: "none" }
  /** A percentage of the bill before any deposit credit. */
  | { kind: "percent"; percent: number }
  /** A fixed tip in whole shillings. */
  | { kind: "amount"; shillings: number };

/** How the tip and extras are shared in `custom` and `by_item` modes. */
export type ExtrasSplit = "proportional" | "even";

export interface BillItem {
  id: string;
  label?: string;
  /** Price of one unit, in cents. */
  unitPriceCents: number;
  quantity: number;
  /** Who shares this item. Empty means everyone at the table. */
  sharedBy: readonly string[];
}

/** Service charge, VAT or levy lines not already inside item prices. */
export interface BillExtra {
  label: string;
  amountCents: number;
}

/** A deposit already paid, which comes off the bill (refund table row "the group shows up"). */
export interface DepositCredit {
  memberId: string;
  shillings: number;
}

interface CommonInput {
  /** Member IDs in display order. The organiser should come first; ties in rounding go to the earliest. */
  members: readonly string[];
  tip?: Tip;
  credits?: readonly DepositCredit[];
}

export interface EvenInput extends CommonInput {
  mode: "even";
  /** Bill total in cents, including everything printed on the bill. */
  totalCents: number;
}

export interface CustomInput extends CommonInput {
  mode: "custom";
  totalCents: number;
  /** Fixed amounts in whole shillings. Members not listed share what is left evenly. */
  fixed: readonly { memberId: string; shillings: number }[];
  tipSplit?: ExtrasSplit;
}

export interface ByItemInput extends CommonInput {
  mode: "by_item";
  items: readonly BillItem[];
  extras?: readonly BillExtra[];
  tipSplit?: ExtrasSplit;
  extrasSplit?: ExtrasSplit;
}

export type SquareUpInput = EvenInput | CustomInput | ByItemInput;

export interface ShareLine {
  memberId: string;
  /** What this person ate and drank, plus their part of extras and tip, in whole shillings. */
  share: number;
  /** Deposit this person already paid. */
  credit: number;
  /** share - credit. Negative means the others' payments cover money this person already put in. */
  due: number;
}

export interface SquareUpResult {
  mode: SquareUpInput["mode"];
  /** Bill in cents as entered (items and extras, before tip). */
  billCents: number;
  /** Bill rounded up to whole shillings. */
  billShillings: number;
  tipShillings: number;
  /** billShillings + tipShillings. Always equals the sum of shares. */
  totalShillings: number;
  creditShillings: number;
  /** totalShillings - creditShillings: what is still to be paid on the night. Equals the sum of `due`. */
  toCollectShillings: number;
  lines: ShareLine[];
}

export class SquareUpError extends MoneyError {
  constructor(message: string) {
    super(message);
    this.name = "SquareUpError";
  }
}

function checkMembers(members: readonly string[]): void {
  if (members.length === 0) throw new SquareUpError("a Square up needs at least one member");
  if (members.length > MAX_MEMBERS) throw new SquareUpError(`a Square up has at most ${MAX_MEMBERS} members`);
  const seen = new Set<string>();
  for (const m of members) {
    if (!m) throw new SquareUpError("member IDs must not be empty");
    if (seen.has(m)) throw new SquareUpError(`member ${m} is listed twice`);
    seen.add(m);
  }
}

function tipShillings(tip: Tip | undefined, billCents: number): number {
  if (!tip || tip.kind === "none") return 0;
  if (tip.kind === "amount") {
    if (!isWholeAmount(tip.shillings)) throw new SquareUpError("a tip must be a whole number of shillings");
    return tip.shillings;
  }
  if (!Number.isFinite(tip.percent) || tip.percent < 0 || tip.percent > 100) {
    throw new SquareUpError("a tip percentage must be between 0 and 100");
  }
  // Tip on the bill, rounded up to a whole shilling.
  return centsToShillingsUp(percentOfCents(billCents, tip.percent));
}

function applyCredits(
  members: readonly string[],
  shares: readonly number[],
  credits: readonly DepositCredit[] | undefined,
): { lines: ShareLine[]; creditTotal: number } {
  const creditBy = new Map<string, number>();
  for (const c of credits ?? []) {
    if (!members.includes(c.memberId)) throw new SquareUpError(`credit for ${c.memberId}, who is not in this Square up`);
    if (!Number.isSafeInteger(c.shillings) || c.shillings <= 0) {
      throw new SquareUpError("a deposit credit must be a whole number of shillings above zero");
    }
    creditBy.set(c.memberId, (creditBy.get(c.memberId) ?? 0) + c.shillings);
  }
  let creditTotal = 0;
  const lines = members.map((memberId, i) => {
    const share = shares[i] ?? 0;
    const credit = creditBy.get(memberId) ?? 0;
    creditTotal += credit;
    return { memberId, share, credit, due: share - credit };
  });
  return { lines, creditTotal };
}

/** Turns per-member cents into whole shillings that add up to `targetShillings`. */
function toWholeShillings(memberCents: readonly number[], targetShillings: number): number[] {
  const floors = memberCents.map((c) => Math.floor(c / 100));
  const floorSum = floors.reduce((a, b) => a + b, 0);
  const leftover = targetShillings - floorSum;
  if (leftover < 0 || leftover > memberCents.filter((c) => c % 100 > 0).length) {
    throw new SquareUpError("internal rounding error");
  }
  // Only people with a part of a shilling left over can take a rounding
  // shilling, so someone who had nothing never pays one.
  const order = memberCents
    .map((c, i) => ({ r: c % 100, i }))
    .filter((x) => x.r > 0)
    .sort((a, b) => (b.r === a.r ? a.i - b.i : b.r - a.r));
  const out = floors.slice();
  for (let k = 0; k < leftover; k++) {
    const pick = order[k];
    if (pick) out[pick.i] = (out[pick.i] ?? 0) + 1;
  }
  return out;
}

function evenSplit(input: EvenInput): SquareUpResult {
  assertCents(input.totalCents, "totalCents");
  const billShillings = centsToShillingsUp(input.totalCents);
  const tip = tipShillings(input.tip, input.totalCents);
  const total = billShillings + tip;
  const shares = allocateByWeight(total, input.members.map(() => 1));
  return finish("even", input, input.totalCents, billShillings, tip, shares);
}

function customSplit(input: CustomInput): SquareUpResult {
  assertCents(input.totalCents, "totalCents");
  const billShillings = centsToShillingsUp(input.totalCents);
  const fixedBy = new Map<string, number>();
  for (const f of input.fixed) {
    if (!input.members.includes(f.memberId)) throw new SquareUpError(`fixed amount for ${f.memberId}, who is not in this Square up`);
    if (fixedBy.has(f.memberId)) throw new SquareUpError(`${f.memberId} has two fixed amounts`);
    if (!isWholeAmount(f.shillings)) throw new SquareUpError("fixed amounts must be whole shillings");
    fixedBy.set(f.memberId, f.shillings);
  }
  const fixedSum = [...fixedBy.values()].reduce((a, b) => a + b, 0);
  const rest = input.members.filter((m) => !fixedBy.has(m));
  const left = billShillings - fixedSum;
  if (left < 0) {
    throw new SquareUpError(`fixed amounts add up to ${fixedSum}, more than the bill of ${billShillings}`);
  }
  if (rest.length === 0 && left !== 0) {
    throw new SquareUpError(`fixed amounts add up to ${fixedSum} but the bill is ${billShillings}; ${left} is not covered`);
  }
  const restShares = allocateByWeight(left, rest.map(() => 1));
  const base = input.members.map((m) => fixedBy.get(m) ?? restShares[rest.indexOf(m)] ?? 0);

  const tip = tipShillings(input.tip, input.totalCents);
  const tipParts =
    (input.tipSplit ?? "proportional") === "even"
      ? allocateByWeight(tip, input.members.map(() => 1))
      : allocateByWeight(tip, base);
  const shares = base.map((b, i) => b + (tipParts[i] ?? 0));
  return finish("custom", input, input.totalCents, billShillings, tip, shares);
}

function byItemSplit(input: ByItemInput): SquareUpResult {
  if (input.items.length === 0) throw new SquareUpError("a split by item needs at least one item");
  const index = new Map(input.members.map((m, i) => [m, i] as const));
  const memberCents = input.members.map(() => 0);
  const itemIds = new Set<string>();
  let itemsCents = 0;

  for (const item of input.items) {
    if (itemIds.has(item.id)) throw new SquareUpError(`item ${item.id} is listed twice`);
    itemIds.add(item.id);
    assertCents(item.unitPriceCents, `price of ${item.id}`);
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new SquareUpError(`quantity of ${item.id} must be a whole number above zero`);
    }
    const sharers = item.sharedBy.length === 0 ? input.members : item.sharedBy;
    const unique = new Set(sharers);
    if (unique.size !== sharers.length) throw new SquareUpError(`item ${item.id} lists a member twice`);
    for (const s of sharers) {
      if (!index.has(s)) throw new SquareUpError(`item ${item.id} is shared by ${s}, who is not in this Square up`);
    }
    const cost = item.unitPriceCents * item.quantity;
    itemsCents += cost;
    // Sharers in table order, so rounding favours the same people every time.
    const ordered = input.members.filter((m) => unique.has(m));
    const parts = allocateByWeight(cost, ordered.map(() => 1));
    ordered.forEach((m, k) => {
      const i = index.get(m) ?? 0;
      memberCents[i] = (memberCents[i] ?? 0) + (parts[k] ?? 0);
    });
  }

  let extrasCents = 0;
  for (const e of input.extras ?? []) {
    assertCents(e.amountCents, `extra ${e.label}`);
    extrasCents += e.amountCents;
  }
  const subtotals = memberCents.slice();
  const extrasParts =
    (input.extrasSplit ?? "proportional") === "even"
      ? allocateByWeight(extrasCents, input.members.map(() => 1))
      : allocateByWeight(extrasCents, subtotals);
  const withExtras = memberCents.map((c, i) => c + (extrasParts[i] ?? 0));

  const billCents = itemsCents + extrasCents;
  const billShillings = centsToShillingsUp(billCents);
  const base = toWholeShillings(withExtras, billShillings);

  const tip = tipShillings(input.tip, billCents);
  const tipParts =
    (input.tipSplit ?? "proportional") === "even"
      ? allocateByWeight(tip, input.members.map(() => 1))
      : allocateByWeight(tip, withExtras);
  const shares = base.map((b, i) => b + (tipParts[i] ?? 0));
  return finish("by_item", input, billCents, billShillings, tip, shares);
}

function finish(
  mode: SquareUpInput["mode"],
  input: CommonInput,
  billCents: number,
  billShillings: number,
  tip: number,
  shares: number[],
): SquareUpResult {
  const total = billShillings + tip;
  const sum = shares.reduce((a, b) => a + b, 0);
  if (sum !== total) throw new SquareUpError(`internal error: shares add up to ${sum}, not ${total}`);
  const { lines, creditTotal } = applyCredits(input.members, shares, input.credits);
  if (creditTotal > total) {
    throw new SquareUpError(`deposit credit of ${creditTotal} is more than the bill of ${total}; the venue owes the difference`);
  }
  return {
    mode,
    billCents,
    billShillings,
    tipShillings: tip,
    totalShillings: total,
    creditShillings: creditTotal,
    toCollectShillings: total - creditTotal,
    lines,
  };
}

/** Works out each person's share. Throws `SquareUpError` on input that does not add up. */
export function squareUp(input: SquareUpInput): SquareUpResult {
  checkMembers(input.members);
  switch (input.mode) {
    case "even":
      return evenSplit(input);
    case "custom":
      return customSplit(input);
    case "by_item":
      return byItemSplit(input);
    default: {
      const never: never = input;
      throw new SquareUpError(`unknown mode ${(never as { mode: string }).mode}`);
    }
  }
}
