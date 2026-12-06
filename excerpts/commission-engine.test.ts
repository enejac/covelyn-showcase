// Excerpt from tests/unit/engine.test.ts in the private Covelyn repository.
// Shown for review only: not a complete or runnable module. All rights reserved.
// Fixture helpers (input, premium, rule, policy, agents) omitted.

describe("clawback", () => {
  const advances: PriorAdvance[] = [
    { policyId: "pol1", agentId: "a", sourceAgentId: "a", amountCents: 40_000, points: 391, levelCode: "L1" },
    { policyId: "pol1", agentId: "b", sourceAgentId: "a", amountCents: 9_999, points: 0, levelCode: "L3" },
  ];
  const cancel = premium({ kind: "cancellation", installmentNo: 5, premiumCents: 0, statedCommissionCents: 0 });

  it.each([
    [2, 10_000],
    [3, 6_500],
    [6, 6_500],
    [7, 2_750],
    [12, 2_750],
  ])("after %i paid installments reclaims %i bp of every advance", (paid, bp) => {
    const result = calculateSettlement(
      input({ events: [cancel], priorAdvances: new Map([["pol1", advances]]), paidInstallments: new Map([["pol1", paid]]) }),
    );
    expect(result.lines.map((l) => l.amountCents)).toEqual(advances.map((a) => -applyRate(a.amountCents, bp)));
    expect(result.lines.every((l) => l.kind === "clawback")).toBe(true);
    expect(result.lines[0].points).toBe(-Math.round((391 * bp) / 10_000));
  });

  it("reclaims nothing once the schedule is complete", () => {
    const result = calculateSettlement(
      input({ events: [cancel], priorAdvances: new Map([["pol1", advances]]), paidInstallments: new Map([["pol1", 13]]) }),
    );
    expect(result.lines).toEqual([]);
    expect(result.expectedByRow.get("row1")).toBe(0);
  });
});

describe("career levels", () => {
  it("applies a promotion only from the period after the points were earned", () => {
    const before = calculateSettlement(input({ events: [premium()], pointsBefore: new Map([["a", 249]]) }));
    expect(before.lines[0].levelCode).toBe("L1");
    const after = calculateSettlement(input({ events: [premium()], pointsBefore: new Map([["a", 250]]) }));
    expect(after.lines[0].levelCode).toBe("L2");
  });
});

// ---------- property-based invariants ----------

const ladderArb = fc
  .array(fc.tuple(fc.integer({ min: 1, max: 5_000 }), fc.integer({ min: 0, max: 500 }), fc.integer({ min: 0, max: 2_000 })), {
    minLength: 1,
    maxLength: 6,
  })
  .map((steps) => {
    // build a coherent ladder: thresholds strictly increasing, shares and point values non-decreasing
    let min = 0;
    let share = 1_000;
    let cpp = 50;
    return steps.map(([dMin, dCpp, dShare], i): CareerLevel => {
      if (i > 0) min += dMin;
      cpp += dCpp;
      share = Math.min(10_000, share + dShare);
      return { id: `l${i}`, code: `L${i + 1}`, name: `Level ${i + 1}`, minPoints: min, centsPerPoint: cpp, shareBp: share };
    });
  });

/** Random forest: agent i's mentor is any agent with a smaller index (or none). */
const treeArb = fc.integer({ min: 1, max: 12 }).chain((n) =>
  fc.tuple(
    fc.tuple(...Array.from({ length: n }, (_, i) => (i === 0 ? fc.constant(-1) : fc.integer({ min: -1, max: i - 1 })))),
    fc.array(fc.integer({ min: 0, max: 10_000 }), { minLength: n, maxLength: n }),
  ),
);

describe("engine invariants (property-based)", () => {
  it("the hierarchy never receives more than the highest share in the chain, and never less than zero per line", () => {
    fc.assert(
      fc.property(
        ladderArb,
        treeArb,
        fc.integer({ min: 0, max: 5_000_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.boolean(),
        (ladder, [mentors, opening], premiumCents, rateBp, upfront) => {
          const tree = agents(mentors.map((m, i) => [`a${i}`, m < 0 ? null : `a${m}`, opening[i]]));
          const producer = `a${mentors.length - 1}`;
          const r = rule({ initialRateBp: rateBp, payout: upfront ? "upfront" : "per_installment" });
          const pol = policy({ agentId: producer, annualPremiumCents: premiumCents * 12 });
          const result = calculateSettlement(
            input({
              agents: tree,
              levels: ladder,
              rules: [r],
              policies: new Map([["pol1", pol]]),
              events: [premium({ premiumCents, statedCommissionCents: applyRate(premiumCents, rateBp) })],
            }),
          );
          const base = upfront ? applyRate(pol.annualPremiumCents, rateBp) : applyRate(premiumCents, rateBp);
          const maxShare = Math.max(...ladder.map((l) => l.shareBp));
          const total = sum(result.lines.map((l) => l.amountCents));
          return (
            result.lines.every((l) => l.amountCents >= 0) &&
            total <= base &&
            total <= applyRate(base, maxShare) &&
            result.lines.filter((l) => l.kind === "own").length === 1
          );
        },
      ),
      { numRuns: 300 },
    );
  });

  it("does not depend on the order of statement rows", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 24 }), { minLength: 1, maxLength: 20 }), fc.integer(), (installments, seed) => {
        const events = installments.map((n, i) => premium({ rowId: `row${String(i).padStart(3, "0")}`, installmentNo: n, statedCommissionCents: 0 }));
        const shuffled = [...events].sort((x, y) => ((x.rowId.charCodeAt(4) * seed) % 7) - ((y.rowId.charCodeAt(4) * seed) % 7));
        const a = calculateSettlement(input({ events }));
        const b = calculateSettlement(input({ events: shuffled }));
        return JSON.stringify(a.lines) === JSON.stringify(b.lines);
      }),
    );
  });

  it("a clawback never exceeds the advance it reverses", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000 }), fc.integer({ min: 0, max: 30 }), (amount, paid) => {
        const result = calculateSettlement(
          input({
            events: [premium({ kind: "cancellation", premiumCents: 0, statedCommissionCents: 0 })],
            priorAdvances: new Map([["pol1", [{ policyId: "pol1", agentId: "a", sourceAgentId: "a", amountCents: amount, points: 0, levelCode: "L1" }]]]),
            paidInstallments: new Map([["pol1", paid]]),
          }),
        );
        const reclaimed = -sum(result.lines.map((l) => l.amountCents));
        return reclaimed >= 0 && reclaimed <= amount;
      }),
    );
  });
});
