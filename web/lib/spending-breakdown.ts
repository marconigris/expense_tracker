type SpendingMonth = { month: string; bySpend: Record<string, number>; personalDetail: Record<string, number> };
export type SpendingLine = { name: string; total: number; months: number; details?: [string, number][]; currentIncluded?: boolean };

export function householdSpendingBucket(entityName: string, category: string | null): string {
  return category === "Vuelos" || category === "Parapente" ? "Personal" : entityName;
}

// Marco's confirmed stays for 2026. Other years use the months with expenses until a stay is defined.
const STAYS: Record<string, string[]> = {
  "Vida Europa": ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09"],
  "Vida Brasil": ["2026-10", "2026-11"],
  "Vida Cabarete": ["2026-01", "2026-02", "2026-03", "2026-04", "2026-12"],
};

export function spendingBreakdown(completed: SpendingMonth[], calendar: SpendingMonth[], currentMonth: string, overallMonths: number): SpendingLine[] {
  const totals: Record<string, number> = {};
  const detail: Record<string, number> = {};
  for (const month of completed) {
    for (const [name, amount] of Object.entries(month.bySpend)) totals[name] = (totals[name] ?? 0) + amount;
    for (const [name, amount] of Object.entries(month.personalDetail)) detail[name] = (detail[name] ?? 0) + amount;
  }
  // December in Cabarete is included while in progress, as requested.
  const current = currentMonth === "2026-12" ? calendar.find((m) => m.month === currentMonth) : undefined;
  if (current?.bySpend["Vida Cabarete"]) totals["Vida Cabarete"] = (totals["Vida Cabarete"] ?? 0) + current.bySpend["Vida Cabarete"];
  return Object.entries(totals).map(([name, total]) => {
    const stay = STAYS[name];
    const applicable = calendar.filter((m) => m.month < currentMonth || (name === "Vida Cabarete" && m.month === "2026-12" && currentMonth === "2026-12"));
    const months = stay ? applicable.filter((m) => stay.includes(m.month) || (!m.month.startsWith("2026-") && Boolean(m.bySpend[name]))).length : overallMonths;
    return { name, total, months: Math.max(1, months), ...(name === "Personal" ? { details: Object.entries(detail).sort((a, b) => b[1] - a[1]) as [string, number][] } : {}),
      ...(name === "Vida Cabarete" && currentMonth === "2026-12" ? { currentIncluded: true } : {}) };
  }).sort((a, b) => b.total - a.total);
}
