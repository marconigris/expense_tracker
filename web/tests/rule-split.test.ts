import assert from "node:assert/strict";
import test from "node:test";
import { ruleSplit } from "../lib/review-split";

test("a rule without a split keeps the entity's default", () => {
  assert.equal(ruleSplit({ marcoPercent: null, kind: "normal" }, -100, "personal"), null);
});
test("a 50/50 rule splits a Personal expense with Moni", () => {
  assert.deepEqual(ruleSplit({ marcoPercent: 50, kind: "normal" }, -96, "personal"), [
    { owner: "marco", amount: "-48.00" }, { owner: "moni", amount: "-48.00" }]);
});
test("a 100% rule leaves a Personal expense without allocations", () => {
  assert.deepEqual(ruleSplit({ marcoPercent: 100, kind: "normal" }, -20, "personal"), []);
});
test("a 100% rule in a shared space records Moni's zero share", () => {
  assert.deepEqual(ruleSplit({ marcoPercent: 100, kind: "normal" }, -20, "household"), [
    { owner: "marco", amount: "-20.00" }, { owner: "moni", amount: "0.00" }]);
});
test("income and transfers are never split by a rule", () => {
  assert.equal(ruleSplit({ marcoPercent: 50, kind: "normal" }, 30, "personal"), null);
  assert.equal(ruleSplit({ marcoPercent: 50, kind: "transfer" }, -30, null as unknown as string), null);
});
