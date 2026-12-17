/** All money in Tabline is integer cents (USD). USDC has 6 decimals, so 1 cent = 10_000 base units. */
export type Cents = number;

export const USDC_UNITS_PER_CENT = 10_000n;

export function centsToUsdcUnits(cents: Cents): bigint {
  assertCents(cents);
  return BigInt(cents) * USDC_UNITS_PER_CENT;
}

export function usdcUnitsToCents(units: bigint): Cents {
  return Number(units / USDC_UNITS_PER_CENT);
}

export function assertCents(value: number, label = "amount"): void {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be an integer number of cents`);
}

/** Parse user input such as "12", "12.5", "$1,204.50" into cents. Returns null when invalid. */
export function parseAmount(input: string): Cents | null {
  const clean = input.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export function formatUsd(cents: Cents, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(cents);
  const body = `$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
  if (cents < 0) return `-${body}`;
  if (opts.sign && cents > 0) return `+${body}`;
  return body;
}
