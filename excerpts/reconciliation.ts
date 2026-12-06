// Excerpt from src/domain/reconciliation.ts in the private Covelyn repository.
// Shown for review only: not a complete or runnable module. All rights reserved.
// Complete file.

import type { Cents } from "./money";

export interface ReconciliationRow {
  rowId: string;
  insurerId: string;
  matched: boolean;
  statedCommissionCents: Cents;
  /** Commission the configured rules expect; null when it cannot be computed (no rule). */
  expectedCommissionCents: Cents | null;
}

export interface InsurerReconciliation {
  insurerId: string;
  rows: number;
  statedTotal: Cents;
  expectedTotal: Cents;
  /** stated - expected over matched rows with a computable expectation. */
  difference: Cents;
  unmatchedRows: number;
  unmatchedTotal: Cents;
  uncomputableRows: number;
  mismatchedRowIds: string[];
  balanced: boolean;
}

/**
 * Reconcile what an insurer says it paid with what our configuration says it
 * should have paid. A period may only be confirmed when every insurer is
 * balanced: difference 0, no unmatched rows and no rows we cannot compute.
 */
export function reconcile(rows: readonly ReconciliationRow[]): InsurerReconciliation[] {
  const byInsurer = new Map<string, InsurerReconciliation>();
  for (const row of rows) {
    const r =
      byInsurer.get(row.insurerId) ??
      {
        insurerId: row.insurerId,
        rows: 0,
        statedTotal: 0,
        expectedTotal: 0,
        difference: 0,
        unmatchedRows: 0,
        unmatchedTotal: 0,
        uncomputableRows: 0,
        mismatchedRowIds: [],
        balanced: false,
      };
    r.rows += 1;
    r.statedTotal += row.statedCommissionCents;
    if (!row.matched) {
      r.unmatchedRows += 1;
      r.unmatchedTotal += row.statedCommissionCents;
    } else if (row.expectedCommissionCents === null) {
      r.uncomputableRows += 1;
    } else {
      r.expectedTotal += row.expectedCommissionCents;
      if (row.expectedCommissionCents !== row.statedCommissionCents) r.mismatchedRowIds.push(row.rowId);
    }
    byInsurer.set(row.insurerId, r);
  }
  for (const r of byInsurer.values()) {
    r.difference = r.statedTotal - r.unmatchedTotal - r.expectedTotal - uncomputedStated(rows, r.insurerId);
    r.balanced = r.difference === 0 && r.unmatchedRows === 0 && r.uncomputableRows === 0 && r.mismatchedRowIds.length === 0;
  }
  return [...byInsurer.values()].sort((a, b) => a.insurerId.localeCompare(b.insurerId));
}

function uncomputedStated(rows: readonly ReconciliationRow[], insurerId: string): Cents {
  let total = 0;
  for (const row of rows) {
    if (row.insurerId === insurerId && row.matched && row.expectedCommissionCents === null) total += row.statedCommissionCents;
  }
  return total;
}

export function isPeriodBalanced(results: readonly InsurerReconciliation[]): boolean {
  return results.every((r) => r.balanced);
}
