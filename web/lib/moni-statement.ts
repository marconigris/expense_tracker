/** Openings named like this carry the final Tricount balances; every other opening is a pre-October item kept out of Tricount. */
export const TRICOUNT_OPENING_PREFIX = "Saldo Tricount";

type Row = { date: string; kind: string; currency: string; cents: number; description: string };
export type StatementLine = { label: string; month?: string; cents: number; running: number };
export type Statement = { currency: string; lines: StatementLine[]; total: number };

const MONTH = new Intl.DateTimeFormat("es-AR", { month: "long", timeZone: "UTC" });

/** Months from `start` to `until` inclusive, as YYYY-MM. */
function months(start: string, until: string) {
  const out: string[] = [];
  for (let [y, m] = start.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= until; m === 12 ? (y++, m = 1) : m++) out.push(`${y}-${String(m).padStart(2, "0")}`);
  return out;
}

/**
 * The balance with Moni per currency, read like a bank statement: the Tricount balance at the start, then what each
 * month added. Cents are signed like the shared report: positive means Moni owes Marco.
 */
export function moniStatement(rows: Row[], start: string, untilMonth: string): Statement[] {
  return ["USD", "EUR"].flatMap((currency) => {
    const mine = rows.filter((r) => r.currency === currency);
    if (!mine.length) return [];
    const sum = (list: Row[]) => list.reduce((n, r) => n + r.cents, 0);
    const openings = mine.filter((r) => r.kind === "opening");
    const tricount = openings.filter((r) => r.description.startsWith(TRICOUNT_OPENING_PREFIX));
    const lines: StatementLine[] = [];
    let running = 0;
    const push = (label: string, cents: number, month?: string) => { running += cents; lines.push({ label, month, cents, running }); };
    push("Saldo Tricount al 01/10", sum(tricount));
    const outside = sum(openings.filter((r) => !tricount.includes(r)));
    if (outside) push("Septiembre, fuera de Tricount", outside);
    for (const month of months(start.slice(0, 7), untilMonth)) {
      const label = MONTH.format(new Date(`${month}-01T00:00:00Z`));
      push(label.charAt(0).toUpperCase() + label.slice(1), sum(mine.filter((r) => r.kind !== "opening" && r.date.slice(0, 7) === month)), month);
    }
    return [{ currency, lines, total: running }];
  });
}
