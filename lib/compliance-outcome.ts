export function isSuspensionOutcome(outcome: string) {
  return outcome.toLowerCase().includes("suspension");
}

export function defaultSuspensionDays(outcome: string) {
  return ({ "One-day Suspension": "1", "Three-day Suspension": "3", "One-week Suspension": "5", "Two-week Suspension": "10" } as Record<string, string>)[outcome] ?? "";
}

export function complianceOutcomeAmounts(outcome: string, points: number, suspensionDays: number) {
  if (outcome === "Resolved (No Action)") return { points: 0, deductionDays: 0 };
  if (!isSuspensionOutcome(outcome)) return { points, deductionDays: 0 };
  const fixedDays = outcome === "One-day Suspension" ? 1 : outcome === "Three-day Suspension" ? 3 : suspensionDays;
  return { points: 0, deductionDays: fixedDays };
}

/** Counts `workingDays` weekdays (Mon-Fri) inclusive starting from `startDate` (YYYY-MM-DD). */
export function calculateSuspensionEndDate(startDate: string, workingDays: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return "";
  const target = Math.max(1, Math.ceil(Number.isFinite(workingDays) ? workingDays : 1));
  const current = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(current.getTime())) return "";

  let counted = 0;
  while (counted < target) {
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) {
      counted++;
      if (counted === target) break;
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return current.toISOString().slice(0, 10);
}
