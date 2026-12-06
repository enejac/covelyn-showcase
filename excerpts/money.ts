// Excerpt from src/domain/money.ts in the private Covelyn repository.
// Shown for review only: not a complete or runnable module. All rights reserved.
// First part of the file: rounding, rates, safe sums.

/**
 * Money is represented as integer euro cents everywhere in the system.
 * Rates are integer basis points (1 bp = 0.01 %). No floating point arithmetic
 * is ever used to compute an amount that ends up on a statement.
 */
export type Cents = number;
export type BasisPoints = number;

export const BP_SCALE = 10_000;

export function assertCents(value: number, label = "amount"): asserts value is Cents {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be an integer number of cents, got ${value}`);
  }
}

export function assertBasisPoints(value: number, label = "rate"): asserts value is BasisPoints {
  if (!Number.isInteger(value) || value < 0 || value > BP_SCALE) {
    throw new RangeError(`${label} must be an integer between 0 and ${BP_SCALE} basis points, got ${value}`);
  }
}

/**
 * Divide two bigints rounding half away from zero (commercial rounding).
 */
export function divRoundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  if (denominator === BigInt(0)) throw new RangeError("division by zero");
  const negative = numerator < BigInt(0) !== denominator < BigInt(0);
  const n = numerator < BigInt(0) ? -numerator : numerator;
  const d = denominator < BigInt(0) ? -denominator : denominator;
  const q = n / d;
  const r = n % d;
  const rounded = r * BigInt(2) >= d ? q + BigInt(1) : q;
  return negative ? -rounded : rounded;
}

/** Apply a basis-point rate to an amount of cents with commercial rounding. */
export function applyRate(amount: Cents, rate: BasisPoints): Cents {
  assertCents(amount);
  if (!Number.isInteger(rate)) throw new RangeError(`rate must be an integer, got ${rate}`);
  return Number(divRoundHalfAwayFromZero(BigInt(amount) * BigInt(rate), BigInt(BP_SCALE)));
}

/** Multiply cents by an integer factor (e.g. points × cents-per-point). */
export function multiply(amount: Cents, factor: number): Cents {
  assertCents(amount);
  if (!Number.isSafeInteger(factor)) throw new RangeError(`factor must be an integer, got ${factor}`);
  const result = BigInt(amount) * BigInt(factor);
  const asNumber = Number(result);
  assertCents(asNumber, "product");
  return asNumber;
}

export function sum(amounts: readonly Cents[]): Cents {
  let total = BigInt(0);
  for (const a of amounts) {
    assertCents(a);
    total += BigInt(a);
  }
  const asNumber = Number(total);
  assertCents(asNumber, "sum");
  return asNumber;
}
