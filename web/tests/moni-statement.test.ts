import assert from "node:assert/strict";
import test from "node:test";
import { moniStatement } from "../lib/moni-statement";

const rows = [
  { date: "2026-10-01", kind: "opening", currency: "USD", cents: -156329, description: "Saldo Tricount al 01/10 — Cabarete March April" },
  { date: "2026-10-01", kind: "opening", currency: "USD", cents: 18790, description: "Vida Brasil — vuelo Gol de septiembre" },
  { date: "2026-10-01", kind: "opening", currency: "EUR", cents: -99060, description: "Saldo Tricount al 01/10 — Tarifa 2026" },
  { date: "2026-10-01", kind: "opening", currency: "EUR", cents: 46400, description: "Traslado de saldo anterior — de Europa a Brasil" },
  { date: "2026-10-01", kind: "opening", currency: "EUR", cents: -46400, description: "Traslado de saldo anterior — alojamiento Brasil" },
  { date: "2026-10-15", kind: "normal", currency: "USD", cents: 1000, description: "a" },
  { date: "2026-12-03", kind: "settlement", currency: "EUR", cents: 7500, description: "Pago a Moni" },
];

test("each currency starts from Tricount and adds every month until now", () => {
  const [usd, eur] = moniStatement(rows, "2026-10-01", "2026-12");
  assert.equal(usd.currency, "USD");
  assert.deepEqual(usd.lines.map((l) => [l.label, l.cents, l.running]), [
    ["Saldo Tricount al 01/10", -156329, -156329],
    ["Septiembre, fuera de Tricount", 18790, -137539],
    ["Octubre", 1000, -136539],
    ["Noviembre", 0, -136539],
    ["Diciembre", 0, -136539],
  ]);
  assert.equal(usd.total, -136539);
  // Transfers between spaces cancel out once the view is per currency.
  assert.deepEqual(eur.lines.map((l) => l.label), ["Saldo Tricount al 01/10", "Octubre", "Noviembre", "Diciembre"]);
  assert.equal(eur.total, -99060 + 7500);
});

test("a currency without rows is left out", () => {
  assert.deepEqual(moniStatement(rows.filter((r) => r.currency === "EUR"), "2026-10-01", "2026-10").map((s) => s.currency), ["EUR"]);
});
