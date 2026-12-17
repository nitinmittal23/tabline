import { assertCents, formatUsd, type Cents } from "./money";

export type SplitMode = "equal" | "exact" | "percent" | "shares" | "adjust";

export interface SplitInput {
  userId: string;
  /**
   * equal: ignored · exact: cents · percent: basis points (100% = 10_000) · shares: weight (integer ≥ 0)
   * adjust: signed cents added to (or taken from) an otherwise equal share, like "+$5 for the extra drink"
   */
  value?: number;
}

export interface Share {
  userId: string;
  cents: Cents;
}

export class SplitError extends Error {}

/**
 * Splits `total` cents across participants. Rounding uses largest remainder so the shares
 * always add up to exactly `total`; leftover cents go to the earliest participants on ties.
 */
export function computeShares(total: Cents, mode: SplitMode, inputs: SplitInput[]): Share[] {
  assertCents(total, "total");
  if (total <= 0) throw new SplitError("Amount must be greater than zero");
  if (inputs.length === 0) throw new SplitError("Pick at least one person");
  const ids = new Set(inputs.map((i) => i.userId));
  if (ids.size !== inputs.length) throw new SplitError("Each person can appear only once");

  switch (mode) {
    case "equal":
      return byWeights(total, inputs.map((i) => ({ userId: i.userId, weight: 1 })));
    case "shares": {
      const weights = inputs.map((i) => ({ userId: i.userId, weight: intValue(i.value, "share") }));
      if (weights.every((w) => w.weight === 0)) throw new SplitError("At least one share must be above zero");
      return byWeights(total, weights).filter((s, idx) => weights[idx]!.weight > 0 || s.cents > 0);
    }
    case "percent": {
      const weights = inputs.map((i) => ({ userId: i.userId, weight: intValue(i.value, "percent") }));
      const sum = weights.reduce((a, w) => a + w.weight, 0);
      if (sum !== 10_000) throw new SplitError(`Percentages add up to ${sum / 100}%, not 100%`);
      return byWeights(total, weights).filter((_, idx) => weights[idx]!.weight > 0);
    }
    case "adjust": {
      const adj = inputs.map((i) => {
        const v = i.value ?? 0;
        if (!Number.isSafeInteger(v)) throw new SplitError("Each adjustment must be a whole number of cents");
        return v;
      });
      const rest = total - adj.reduce((a, v) => a + v, 0);
      if (rest < 0) throw new SplitError(`Adjustments add up to more than ${formatUsd(total)}`);
      const base = byWeights(rest, inputs.map((i) => ({ userId: i.userId, weight: 1 })));
      const shares = base.map((b, idx) => ({ userId: b.userId, cents: b.cents + adj[idx]! }));
      if (shares.some((s) => s.cents < 0)) throw new SplitError("An adjustment would make someone's share negative");
      return shares.filter((s) => s.cents > 0);
    }
    case "exact": {
      const shares = inputs.map((i) => ({ userId: i.userId, cents: intValue(i.value, "amount") }));
      const sum = shares.reduce((a, s) => a + s.cents, 0);
      if (sum !== total) throw new SplitError(`Amounts add up to ${formatUsd(sum)}, not ${formatUsd(total)}`);
      return shares.filter((s) => s.cents > 0);
    }
  }
}

function intValue(v: number | undefined, label: string): number {
  if (v === undefined || !Number.isSafeInteger(v) || v < 0) throw new SplitError(`Each ${label} must be a whole number of zero or more`);
  return v;
}

function byWeights(total: Cents, weights: { userId: string; weight: number }[]): Share[] {
  const sum = weights.reduce((a, w) => a + w.weight, 0);
  const raw = weights.map((w, idx) => {
    const exact = (total * w.weight) / sum;
    const floor = Math.floor(exact);
    return { idx, userId: w.userId, floor, rem: exact - floor };
  });
  let left = total - raw.reduce((a, r) => a + r.floor, 0);
  const order = [...raw].sort((a, b) => b.rem - a.rem || a.idx - b.idx);
  for (const r of order) {
    if (left <= 0) break;
    if (weights[r.idx]!.weight === 0) continue;
    r.floor += 1;
    left -= 1;
  }
  return raw.map((r) => ({ userId: r.userId, cents: r.floor }));
}
