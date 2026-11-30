import Ajv from "ajv";
import addFormats from "ajv-formats";

const ajv = new Ajv({ strict: true });
addFormats(ajv);
const isTimestamp = ajv.compile({ type: "string", format: "date-time" });

export const ROLLING_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface BudgetLedger {
  guardrails: { weeklySpendingCeiling: number };
  usage: { runs: Array<{ timestamp: string; creditsSpent: number }> };
}

// Reserve the entire planned batch; never trim it to spend the remaining budget.
export function checkDiscoveryBudget(ledger: BudgetLedger, plannedCredits: number, now: Date) {
  const end = now.getTime();
  const ceiling = ledger?.guardrails?.weeklySpendingCeiling;
  if (!Number.isFinite(end)) throw new Error("Invalid discovery clock");
  if (!Number.isSafeInteger(ceiling) || ceiling < 0) {
    throw new Error("Invalid weekly spending ceiling");
  }
  if (!Number.isSafeInteger(plannedCredits) || plannedCredits < 0) {
    throw new Error("Invalid planned discovery credits");
  }
  if (!Array.isArray(ledger?.usage?.runs)) throw new Error("Invalid discovery run history");

  const start = end - ROLLING_WEEK_MS;
  let creditsUsed = 0;
  for (const run of ledger.usage.runs) {
    const timestamp = isTimestamp(run?.timestamp) ? Date.parse(run.timestamp) : NaN;
    if (!Number.isFinite(timestamp) || timestamp > end) {
      throw new Error("Invalid or future-dated discovery run timestamp");
    }
    if (!Number.isSafeInteger(run?.creditsSpent) || run.creditsSpent < 0) {
      throw new Error("Invalid logged discovery credits");
    }
    // Rolling window is (now - 7 days, now], independent of cached week totals.
    if (timestamp > start) creditsUsed += run.creditsSpent;
    if (!Number.isSafeInteger(creditsUsed)) throw new Error("Discovery credit total overflow");
  }

  return {
    allowed: creditsUsed < ceiling && plannedCredits <= ceiling - creditsUsed,
    creditsUsed,
    plannedCredits,
    ceiling,
    windowStart: new Date(start).toISOString(),
  };
}
