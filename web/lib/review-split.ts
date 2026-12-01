import type { OwnershipAllocation } from "./allocations";
import { partnerSplit } from "./partner-input";

export type ReviewPercent = 0 | 50 | 100;

/** Null represents an existing split that the simple review selector cannot safely edit. */
export function reviewPercent(amount: number, allocations: OwnershipAllocation[]): ReviewPercent | null {
  if (!allocations.length) return 50;
  if (amount >= 0 || allocations.some((a) => a.owner !== "marco" && a.owner !== "moni")) return null;
  if (allocations.reduce((sum, a) => sum + Math.round(Number(a.amount) * 100), 0) !== Math.round(amount * 100)) return null;
  const marco = allocations.filter((a) => a.owner === "marco").reduce((sum, a) => sum + Math.round(Number(a.amount) * 100), 0);
  return ([0, 50, 100] as const).find((percent) => Math.round(Number(partnerSplit(-amount, percent).marco) * 100) === marco) ?? null;
}
