import type { OwnershipAllocation } from "./allocations";
import type { Rule } from "./db/schema";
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

/**
 * Allocations a rule implies for an expense: null keeps the entity's default, an empty list means none
 * (a Personal expense that is all Marco's), otherwise Marco's and Moni's parts.
 */
export function ruleSplit(rule: Pick<Rule, "marcoPercent" | "kind">, amount: number, entityKind: string | undefined) {
  if (rule.marcoPercent == null || rule.kind !== "normal" || amount >= 0) return null;
  if (entityKind === "personal" && rule.marcoPercent === 100) return [];
  const split = partnerSplit(-amount, rule.marcoPercent);
  return [{ owner: "marco" as const, amount: split.marco }, { owner: "moni" as const, amount: split.moni }];
}
