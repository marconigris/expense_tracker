import assert from "node:assert/strict";
import test from "node:test";
import { parsePayment } from "../lib/moni-payment";
import { settlementCents } from "../lib/settlement";

const base = { direction: "to-moni", amount: "75", date: "2026-12-03", note: "", start: "2026-10-01", today: "2026-12-03" };
const amountOf = (input: Partial<typeof base>) => {
  const r = parsePayment({ ...base, ...input });
  return r.ok ? r.amount : null;
};

test("a payment to Moni is money leaving Marco's account; hers is money coming in", () => {
  assert.deepEqual(parsePayment(base), { ok: true, amount: -75, date: "2026-12-03", note: "" });
  assert.equal(amountOf({ direction: "from-moni" }), 75);
});

test("decimal commas and thousands separators are read", () => {
  assert.equal(amountOf({ amount: "1.234,56" }), -1234.56);
  assert.equal(amountOf({ amount: "1,234.56" }), -1234.56);
  assert.equal(amountOf({ amount: "75,5" }), -75.5);
});

test("ambiguous or invalid input is rejected", () => {
  for (const amount of ["", "0", "-5", "1.234", "abc", "1,2,3", "0,001", "1,234", "1.234.5"]) assert.equal(amountOf({ amount }), null, amount);
  assert.equal(amountOf({ direction: "x" }), null);
  assert.equal(amountOf({ date: "2026-09-30" }), null);
  assert.equal(amountOf({ date: "2026-12-04" }), null);
});

test("paying Moni lowers what Marco owes her; her paying lowers what she owes", () => {
  const cents = (amount: number) => settlementCents({ date: "2026-12-03", amount, paidBy: "marco", kind: "settlement", accountId: "cash",
    entityKind: "payable", category: null, marcoShare: 1, allocations: [] });
  assert.equal(cents(amountOf({})!), 7500);
  assert.equal(cents(amountOf({ direction: "from-moni" })!), -7500);
});
