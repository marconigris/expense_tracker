import assert from "node:assert/strict";
import test from "node:test";
import { householdSpendingBucket, spendingBreakdown } from "../lib/spending-breakdown";
import { marcoReportedAmount } from "../lib/allocations";

test("location averages use actual 2026 stays and include current December for Cabarete", () => {
  const calendar = Array.from({ length: 12 }, (_, index) => ({ month: `2026-${String(index + 1).padStart(2, "0")}`, bySpend: {} as Record<string, number>, personalDetail: {} as Record<string, number> }));
  calendar[3].bySpend["Vida Europa"] = 100;
  calendar[8].bySpend["Vida Europa"] = 400;
  calendar[9].bySpend["Vida Brasil"] = 300;
  calendar[10].bySpend["Vida Brasil"] = 500;
  calendar[0].bySpend["Vida Cabarete"] = 500;
  calendar[11].bySpend["Vida Cabarete"] = 100;
  calendar[10].bySpend.Personal = 240;
  calendar[10].personalDetail.Vuelos = 240;
  const rows = spendingBreakdown(calendar.slice(0, 11), calendar, "2026-12", 11);
  const get = (name: string) => rows.find((r) => r.name === name)!;
  assert.equal(get("Vida Europa").total, 500); assert.equal(get("Vida Europa").months, 5);
  assert.equal(get("Vida Brasil").total, 800); assert.equal(get("Vida Brasil").months, 2);
  assert.equal(get("Vida Cabarete").total, 600); assert.equal(get("Vida Cabarete").months, 5); assert.equal(get("Vida Cabarete").currentIncluded, true);
  assert.equal(get("Personal").months, 11); assert.deepEqual(get("Personal").details, [["Vuelos", 240]]);
});

test("a shared flight moves only Marco's share into personal consumption", () => {
  assert.equal(householdSpendingBucket("Vida Brasil", "Vuelos"), "Personal");
  assert.equal(householdSpendingBucket("Vida Europa", "Parapente"), "Personal");
  assert.equal(householdSpendingBucket("Vida Brasil", "Transporte"), "Vida Brasil");
  assert.equal(marcoReportedAmount(-280, -280, [], "household", 0.5), -140);
});
