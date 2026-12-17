import { describe, expect, it } from "vitest";
import {
  centsToUsdcUnits,
  computeShares,
  formatUsd,
  netBalances,
  parseAmount,
  simplifyDebts,
  SplitError,
} from "../src/index";

const sum = (xs: { cents: number }[]) => xs.reduce((a, x) => a + x.cents, 0);

describe("money", () => {
  it("parses and formats", () => {
    expect(parseAmount("12")).toBe(1200);
    expect(parseAmount("$1,204.5")).toBe(120450);
    expect(parseAmount("0.07")).toBe(7);
    expect(parseAmount("1.234")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(formatUsd(120450)).toBe("$1,204.50");
    expect(formatUsd(-5)).toBe("-$0.05");
    expect(formatUsd(5, { sign: true })).toBe("+$0.05");
  });
  it("converts to USDC base units", () => {
    expect(centsToUsdcUnits(1234)).toBe(12_340_000n);
  });
});

describe("computeShares", () => {
  const ppl = (n: number) => Array.from({ length: n }, (_, i) => ({ userId: `u${i}` }));

  it("equal split always sums to the total", () => {
    const s = computeShares(1000, "equal", ppl(3));
    expect(s.map((x) => x.cents)).toEqual([334, 333, 333]);
    for (let total = 1; total < 500; total += 7) {
      for (let n = 1; n <= 7; n++) expect(sum(computeShares(total, "equal", ppl(n)))).toBe(total);
    }
  });

  it("shares split by weight", () => {
    const s = computeShares(10000, "shares", [
      { userId: "a", value: 2 },
      { userId: "b", value: 1 },
      { userId: "c", value: 1 },
    ]);
    expect(s).toEqual([
      { userId: "a", cents: 5000 },
      { userId: "b", cents: 2500 },
      { userId: "c", cents: 2500 },
    ]);
  });

  it("shares with zero weight drops that person", () => {
    const s = computeShares(999, "shares", [
      { userId: "a", value: 1 },
      { userId: "b", value: 0 },
    ]);
    expect(s).toEqual([{ userId: "a", cents: 999 }]);
  });

  it("percent must total 100%", () => {
    expect(() => computeShares(1000, "percent", [{ userId: "a", value: 5000 }])).toThrow(SplitError);
    const s = computeShares(1001, "percent", [
      { userId: "a", value: 3333 },
      { userId: "b", value: 3333 },
      { userId: "c", value: 3334 },
    ]);
    expect(sum(s)).toBe(1001);
  });

  it("exact must match the total", () => {
    expect(() =>
      computeShares(1000, "exact", [
        { userId: "a", value: 400 },
        { userId: "b", value: 500 },
      ]),
    ).toThrow("Amounts add up to $9.00, not $10.00");
    expect(
      computeShares(1000, "exact", [
        { userId: "a", value: 400 },
        { userId: "b", value: 600 },
      ]),
    ).toHaveLength(2);
  });

  it("rejects bad input", () => {
    expect(() => computeShares(0, "equal", ppl(2))).toThrow(SplitError);
    expect(() => computeShares(100, "equal", [])).toThrow(SplitError);
    expect(() => computeShares(100, "equal", [{ userId: "a" }, { userId: "a" }])).toThrow(SplitError);
    expect(() => computeShares(10.5, "equal", ppl(2))).toThrow();
  });
});

describe("balances", () => {
  it("nets expenses and settlements, then simplifies", () => {
    // a pays 90 for a,b,c; b pays 30 for b,c
    const members = ["a", "b", "c"];
    const net = netBalances(members, [
      { paidBy: "a", amountCents: 9000, shares: computeShares(9000, "equal", members.map((userId) => ({ userId }))) },
      { paidBy: "b", amountCents: 3000, shares: computeShares(3000, "equal", [{ userId: "b" }, { userId: "c" }]) },
    ]);
    expect(Object.fromEntries(net)).toEqual({ a: 6000, b: -1500, c: -4500 });
    const plan = simplifyDebts(net);
    expect(plan).toEqual([
      { fromUserId: "c", toUserId: "a", amountCents: 4500 },
      { fromUserId: "b", toUserId: "a", amountCents: 1500 },
    ]);

    const after = netBalances(members, [], plan);
    // settling the plan alone moves each person by exactly their debt
    expect(after.get("a")).toBe(-6000);
  });

  it("settling the plan zeroes everyone out", () => {
    const members = ["a", "b", "c", "d", "e"];
    const expenses = [
      { paidBy: "a", amountCents: 12345, shares: computeShares(12345, "equal", members.map((userId) => ({ userId }))) },
      { paidBy: "c", amountCents: 777, shares: computeShares(777, "equal", [{ userId: "d" }, { userId: "e" }]) },
      { paidBy: "e", amountCents: 5000, shares: computeShares(5000, "shares", [{ userId: "a", value: 3 }, { userId: "b", value: 1 }]) },
    ];
    const plan = simplifyDebts(netBalances(members, expenses));
    expect(plan.length).toBeLessThanOrEqual(members.length - 1);
    const settled = netBalances(members, expenses, plan);
    for (const v of settled.values()) expect(v).toBe(0);
  });
});

describe("adjustment split", () => {
  it("splits the rest equally, then applies each adjustment", () => {
    // $30 dinner, Ana had a $6 extra drink: the other $24 splits three ways.
    const s = computeShares(3000, "adjust", [{ userId: "a", value: 600 }, { userId: "b" }, { userId: "c" }]);
    expect(s).toEqual([
      { userId: "a", cents: 1400 },
      { userId: "b", cents: 800 },
      { userId: "c", cents: 800 },
    ]);
  });
  it("accepts negative adjustments and still sums to the total", () => {
    const s = computeShares(1000, "adjust", [{ userId: "a", value: -200 }, { userId: "b" }]);
    expect(sum(s)).toBe(1000);
    expect(s[0]!.cents).toBe(400);
  });
  it("rejects adjustments larger than the total", () => {
    expect(() => computeShares(1000, "adjust", [{ userId: "a", value: 1200 }, { userId: "b" }])).toThrow(SplitError);
  });
});

describe("simplification across a chain", () => {
  it("I owe X 10 and X owes Y 20: X and I each pay Y 10", () => {
    // Expense 1: X paid $10 for me. Expense 2: Y paid $20 for X.
    const net = netBalances(
      ["me", "x", "y"],
      [
        { paidBy: "x", amountCents: 1000, shares: [{ userId: "me", cents: 1000 }] },
        { paidBy: "y", amountCents: 2000, shares: [{ userId: "x", cents: 2000 }] },
      ],
      [],
    );
    const plan = simplifyDebts(net);
    expect(plan).toHaveLength(2);
    expect(plan).toEqual(
      expect.arrayContaining([
        { fromUserId: "me", toUserId: "y", amountCents: 1000 },
        { fromUserId: "x", toUserId: "y", amountCents: 1000 },
      ]),
    );
  });
});
