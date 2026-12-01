import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/import/csv";

test("ARQ reads signed amounts after statement metadata", () => {
  const csv = "USDs account statement\nAccount holder;Test\nStatement period;01/11/2026 to 30/11/2026\nStarting balance;537.68\n\n"
    + "Completed at (UTC);Created at (UTC);Type;Description;USDs amount\n"
    + "30/11/2026;;Credit settlement;Daily credit card payments;-69.54\n"
    + "29/11/2026 11:16:13;;Transfer from investments;Savings;125.00";
  const result = parseCsv(csv);
  assert.equal(result.format, "arq");
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows, [
    { date: "2026-11-30", amount: -69.54, description: "Credit settlement — Daily credit card payments" },
    { date: "2026-11-29", amount: 125, description: "Transfer from investments — Savings" },
  ]);
});

test("ARQ returns no movements for an empty pesos statement", () => {
  const result = parseCsv("ARS account statement\nStarting balance;0,00\nCompleted at (UTC);Created at (UTC);Type;Description;ARS amount");
  assert.equal(result.format, "arq");
  assert.deepEqual(result.rows, []);
  assert.deepEqual(result.errors, []);
});
