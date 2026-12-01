import assert from "node:assert/strict";
import test from "node:test";
import { reviewPercent } from "../lib/review-split";
import { partnerSplit } from "../lib/partner-input";
import { settlementCents } from "../lib/settlement";

test("review recognizes standard splits and preserves custom allocations", () => {
  assert.equal(reviewPercent(-10.01, []), 50);
  for (const percent of [0, 50, 100] as const) {
    const split = partnerSplit(10.01, percent);
    assert.equal(reviewPercent(-10.01, [{ owner: "marco", amount: split.marco }, { owner: "moni", amount: split.moni }]), percent);
  }
  assert.equal(reviewPercent(-10, [{ owner: "marco", amount: -7 }, { owner: "moni", amount: -3 }]), null);
  assert.equal(reviewPercent(-10, [{ owner: "papa", amount: -10 }]), null);
});

test("standard shares produce the right balance when Marco paid", () => {
  const base = { date: "2026-11-01", amount: -10.01, paidBy: "marco" as const, kind: "normal" as const, accountId: "a", entityKind: "household", category: "Otros", marcoShare: 0.5 };
  for (const [percent, expected] of [[0, 1001], [50, 500], [100, 0]] as const) {
    const split = partnerSplit(10.01, percent);
    assert.equal((settlementCents({ ...base, allocations: [{ owner: "marco", amount: split.marco }, { owner: "moni", amount: split.moni }] }) ?? NaN) + 0, expected);
  }
});
