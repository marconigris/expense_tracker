import assert from "node:assert/strict";
import test from "node:test";
import { parseRevolutTaxReport } from "../lib/import/revolut-tax";

const report = `Current Accounts Summaries
Personal Account (EUR)
Average balance Q1 2026,€0.00,Opening balance,€100.00
Average balance Q2 2026,€0.00,Closing balance,€92.00
Crypto Summaries
Average balance Q1 2026,€0.00,Opening balance,€9.99
Current Accounts Transaction Statements
Personal Account (EUR)
Date,Description,Category,Money in/out,Balance,Tax withheld,Other taxes,Fees
"Jan 1, 2026",Plan,Merchant,-€8.00,€92.00,€0.00,€0.00,€8.00
Flexible Cash Funds Transaction Statements
Flexible Cash Funds  (EUR)
Date,Description,Net return,Tax withheld,Other taxes,Service fees,Net return distributed and withdrawn
"Jan 1, 2026",Interest earned,€0.36,€0.00,€0.00,€0.05,€0.31
Investment Services Transaction Statements`;

test("keeps current-account amount net of fees and imports fund returns after fees", () => {
  const parsed = parseRevolutTaxReport(report)!;
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.groups.find((g) => g.slug === "revolut-eur")!.opening, 100);
  assert.equal(parsed.groups.find((g) => g.slug === "revolut-eur")!.rows[0].amount, -8);
  assert.equal(parsed.groups.find((g) => g.slug === "revolut-ahorro-eur")!.rows[0].amount, 0.31);
});
test("rejects a report when its running balance or net return does not reconcile", () => {
  assert.ok(parseRevolutTaxReport(report.replace("€92.00,€0.00", "€91.00,€0.00"))!.errors.length);
  assert.ok(parseRevolutTaxReport(report.replace("€0.05,€0.31", "€0.05,€0.32"))!.errors.length);
});
test("does not identify normal CSVs as tax reports", () => assert.equal(parseRevolutTaxReport("Date,Amount\n2026-01-01,1"), null));

const usdFirstEur = `Current Accounts Summaries
Personal Account (USD)
,,"Opening balance",€325.20,"$363.31"
,,"Closing balance",€669.40,"$729.24"
Flexible Cash Funds  (USD)
,,"Opening balance","$1,000.00","€900.00"
,,"Closing balance","$502.20","€450.00"
Current Accounts Transaction Statements
Personal Account (USD)
Date,Description,Category,Money in/out,Money in/out,Balance,Balance,Tax withheld,Tax withheld,Other taxes,Other taxes,Fees,Fees
"Nov 10, 2026",Google One,Merchant,-€8.91,-$9.99,€308.95,$353.32,€0.00,$0.00,€0.00,$0.00,€0.00,$0.00
"Nov 30, 2026",From USD Flexible Cash Funds,Others,€458.97,$500.00,€669.40,$853.32,€0.00,$0.00,€0.00,$0.00,€0.00,$0.00
Flexible Cash Funds Transaction Statements
Flexible Cash Funds  (USD)
Date,Description,Net return,Net return,Tax withheld,Tax withheld,Other taxes,Other taxes,Service fees,Service fees,Net return distributed and withdrawn,Net return distributed and withdrawn
"Nov 1, 2026",Interest earned,$1.40,€1.25,$0.00,€0.00,$0.00,€0.00,$0.30,€0.25,$1.10,€1.00
"Nov 2, 2026",Interest earned,$1.40,€1.25,$0.00,€0.00,$0.00,€0.00,$0.30,€0.25,$1.10,€1.00
Total,,$2.80,€2.50,$0.00,€0.00,$0.00,€0.00,$0.60,€0.50,$2.20,€2.00
Investment Services Transaction Statements`;

test("reads the account-currency column whichever order Revolut uses", () => {
  const parsed = parseRevolutTaxReport(usdFirstEur.replace("$729.24", "$853.32"))!;
  const usd = parsed.groups.find((g) => g.slug === "revolut-usd")!;
  assert.equal(usd.opening, 363.31);
  assert.deepEqual(usd.rows.map((r) => [r.amount, r.sourceAmountEur]), [[-9.99, -8.91], [500, 458.97]]);
});

test("groups fund returns by month and mirrors moves to the current account", () => {
  const parsed = parseRevolutTaxReport(usdFirstEur.replace("$729.24", "$853.32"))!;
  assert.deepEqual(parsed.errors, []);
  const fund = parsed.groups.find((g) => g.slug === "revolut-ahorro-usd")!;
  assert.deepEqual(fund.rows.map((r) => [r.date, r.amount, r.description]), [
    ["2026-11-02", 2.2, "Interés neto noviembre - Revolut Flexible Cash Funds"],
    ["2026-11-30", -500, "Hacia cuenta personal USD"],
  ]);
});
