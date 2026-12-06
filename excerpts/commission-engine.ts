// Excerpt from src/domain/commission/engine.ts in the private Covelyn repository.
// Shown for review only: not a complete or runnable module. All rights reserved.
// Imports and types omitted; see the case study README for context.

/**
 * Distribute a commission base up the mentor chain using a telescoping
 * differential: each agent receives `value(maxLevelSoFar) - alreadyPaid`.
 * The total paid is therefore exactly `value(highestLevelInChain)` with no
 * rounding drift, and nobody in the chain is ever paid twice for the same level.
 */
function distribute(
  chain: readonly AgentNode[],
  levelOf: (agentId: string) => CareerLevel,
  value: (level: CareerLevel) => Cents,
): { agentId: string; amount: Cents; level: CareerLevel }[] {
  const out: { agentId: string; amount: Cents; level: CareerLevel }[] = [];
  let best: CareerLevel | null = null;
  let paid = 0;
  for (const node of chain) {
    const level = levelOf(node.id);
    if (best === null || value(level) > value(best)) best = level;
    const amount = value(best) - paid;
    if (amount > 0 || node === chain[0]) out.push({ agentId: node.id, amount, level });
    paid += amount;
  }
  return out;
}

export function pointsFor(rule: CommissionRule, annualPremiumCents: Cents): number {
  // points = annual premium in EUR / 1000 * factor, rounded down to whole points
  return Math.floor((annualPremiumCents * rule.pointsPer1000Eur) / 100_000);
}

export function calculateSettlement(input: EngineInput): EngineResult {
  const ladder = normalizeLadder(input.levels);
  const lines: SettlementLine[] = [];
  const issues: EngineIssue[] = [];
  const expectedByRow = new Map<string, Cents | null>();

  const levelCache = new Map<string, CareerLevel>();
  const levelOf = (agentId: string) => {
    let level = levelCache.get(agentId);
    if (!level) {
      const agent = input.agents.get(agentId);
      if (!agent) throw new RangeError(`unknown agent ${agentId}`);
      level = effectiveLevel(ladder, agent, input.pointsBefore.get(agentId) ?? 0);
      levelCache.set(agentId, level);
    }
    return level;
  };

  // Deterministic order: the result must not depend on file or query order.
  const events = [...input.events].sort((a, b) => (a.rowId < b.rowId ? -1 : a.rowId > b.rowId ? 1 : 0));

  for (const event of events) {
    const policy = input.policies.get(event.policyId);
    if (!policy) {
      expectedByRow.set(event.rowId, null);
      issues.push({ rowId: event.rowId, code: "unknown_policy", message: `policy ${event.policyId} not found` });
      continue;
    }
    const rule = ruleFor(input.rules, policy.productId, policy.startDate);
    if (!rule) {
      expectedByRow.set(event.rowId, null);
      issues.push({
        rowId: event.rowId,
        code: "no_rule",
        message: `no commission rule configured for the product of policy ${policy.id} on ${policy.startDate}`,
      });
      continue;
    }

    if (event.kind === "cancellation") {
      // Insurers stop paying on cancellation; nothing is expected from them.
      expectedByRow.set(event.rowId, 0);
      const paid = input.paidInstallments.get(policy.id) ?? 0;
      const rate = clawbackRate(rule.clawback, paid);
      if (rate === 0) continue;
      for (const advance of input.priorAdvances.get(policy.id) ?? []) {
        const amount = -applyRate(advance.amountCents, rate);
        const points = -Math.round((advance.points * rate) / 10_000);
        if (amount === 0 && points === 0) continue;
        lines.push({
          period: input.period,
          agentId: advance.agentId,
          sourceAgentId: advance.sourceAgentId,
          policyId: policy.id,
          rowId: event.rowId,
          kind: "clawback",
          amountCents: amount,
          points,
          levelCode: advance.levelCode,
          advance: false,
          description: `Clawback ${(rate / 100).toFixed(2)} % after ${paid} paid installment(s)`,
        });
      }
      continue;
    }

    const year = policyYear(event.installmentNo, policy.installmentsPerYear);
    const agencyRate = agencyRateForYear(rule, year);
    const expected = applyRate(event.premiumCents, agencyRate);
    expectedByRow.set(event.rowId, expected);
    if (expected !== event.statedCommissionCents) {
      issues.push({
        rowId: event.rowId,
        code: "commission_mismatch",
        message: `insurer stated ${event.statedCommissionCents} cents, rules expect ${expected} cents`,
      });
    }

    const chain = uplineOf(input.agents, policy.agentId);
    const isYearOneUpfront = year === 1 && rule.payout === "upfront";
    if (isYearOneUpfront && event.installmentNo !== 1) continue; // already advanced on installment 1

    let shares: { agentId: string; amount: Cents; level: CareerLevel }[];
    let points = 0;
    let description: string;
    if (isYearOneUpfront && rule.method === "points") {
      points = pointsFor(rule, policy.annualPremiumCents);
      shares = distribute(chain, levelOf, (level) => multiply(level.centsPerPoint, points));
      description = `Year-1 advance: ${points} points`;
    } else if (isYearOneUpfront) {
      const base = applyRate(policy.annualPremiumCents, rule.initialRateBp);
      shares = distribute(chain, levelOf, (level) => applyRate(base, level.shareBp));
      description = "Year-1 advance on annual premium";
    } else {
      shares = distribute(chain, levelOf, (level) => applyRate(expected, level.shareBp));
      description = `Installment ${event.installmentNo} (policy year ${year})`;
    }

    shares.forEach((share, index) => {
      const own = index === 0;
      lines.push({
        period: input.period,
        agentId: share.agentId,
        sourceAgentId: policy.agentId,
        policyId: policy.id,
        rowId: event.rowId,
        kind: own ? "own" : "team",
        amountCents: share.amount,
        points: own ? points : 0,
        levelCode: share.level.code,
        advance: isYearOneUpfront,
        description: own ? description : `Team override: ${description.toLowerCase()}`,
      });
    });
  }

  return { lines, expectedByRow, issues };
}
