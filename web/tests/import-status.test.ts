import assert from "node:assert/strict";
import test from "node:test";
import { accountImportStatuses, isStatementStale } from "../lib/import-status";
import { formatDate, formatTimestampDate } from "../lib/format";

test("last upload and latest movement are distinct, including multicurrency and duplicate uploads", () => {
  const batches = [
    { id: "first", accountId: "eur", filename: "first.csv", createdAt: new Date("2026-11-02T12:00:00Z") },
    { id: "second", accountId: "eur", filename: "duplicate.csv", createdAt: new Date("2026-12-01T12:00:00Z") },
    { id: "third", accountId: "eur", filename: "older.csv", createdAt: new Date("2026-11-03T12:00:00Z") },
  ];
  const activity = [
    { batchId: "first", accountId: "eur", lastMovement: "2026-10-31", count: 4 },
    { batchId: "first", accountId: "usd", lastMovement: "2026-10-30", count: 2 },
    { batchId: "third", accountId: "eur", lastMovement: "2026-09-01", count: 2 },
  ];
  const result = accountImportStatuses(batches, activity);
  assert.equal(result.get("eur")?.filename, "duplicate.csv");
  assert.equal(result.get("eur")?.importedCount, 0);
  assert.equal(result.get("eur")?.lastMovement, "2026-10-31");
  assert.equal(result.get("usd")?.filename, "first.csv");
});

test("dates use day/month/two-digit year without shifting stored calendar dates", () => {
  assert.equal(formatDate("2026-12-01"), "01/12/26");
  assert.equal(formatTimestampDate(new Date("2026-12-01T02:00:00Z")), "30/11/26");
});

test("only uploads older than 30 days are flagged", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  assert.equal(isStatementStale(undefined, now), false);
  assert.equal(isStatementStale(new Date("2026-11-01T12:00:00Z"), now), false);
  assert.equal(isStatementStale(new Date("2026-11-01T11:59:59Z"), now), true);
  assert.equal(isStatementStale(new Date("2026-12-02T12:00:00Z"), now), false);
});
