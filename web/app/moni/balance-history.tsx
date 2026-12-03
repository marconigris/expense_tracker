import { formatMoney } from "@/lib/format";

type Detail = { date: string; currency: string; cents: number };

export function BalanceHistory({ details }: { details: Detail[] }) {
  if (!details.length) return null;
  const months = [...new Set(details.map((d) => d.date.slice(0, 7)))].sort();
  const currencies = ["USD", "EUR"].filter((c) => details.some((d) => d.currency === c));
  return <section className="rounded-xl border border-line bg-card p-4">
    <h2 className="font-medium">Evolución del balance</h2>
    <p className="mt-1 text-xs text-muted">Saldo acumulado al último movimiento de cada mes. Arriba de cero: Moni te debe; abajo: le debés a Moni.</p>
    <div className="mt-4 grid gap-5 md:grid-cols-2">{currencies.map((currency) => {
      const points = months.map((month) => ({ month, value: details.filter((d) => d.currency === currency && d.date.slice(0, 7) <= month).reduce((sum, d) => sum + d.cents, 0) / 100 }));
      const min = Math.min(0, ...points.map((p) => p.value));
      const max = Math.max(0, ...points.map((p) => p.value));
      const range = max - min || 1;
      const x = (i: number) => points.length === 1 ? 150 : 12 + i * 276 / (points.length - 1);
      const y = (v: number) => 12 + (max - v) * 96 / range;
      return <div key={currency}><p className="mb-2 text-sm font-medium">{currency}</p>
        <svg viewBox="0 0 300 120" className="h-32 w-full overflow-visible" role="img" aria-label={`Evolución del balance en ${currency}`}>
          <line x1="12" x2="288" y1={y(0)} y2={y(0)} stroke="var(--line)" strokeDasharray="4 4" />
          <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke="var(--chart)" strokeWidth="2.5" strokeLinejoin="round" />
          {points.map((p, i) => <circle key={p.month} cx={x(i)} cy={y(p.value)} r="4" fill="var(--chart)"><title>{p.month.slice(5)}/{p.month.slice(2, 4)}: {formatMoney(p.value, currency)}</title></circle>)}
        </svg>
        <div className="mt-2 flex justify-between gap-2 text-xs text-muted">{points.map((p) => <div key={p.month} className="text-center"><p>{p.month.slice(5)}/{p.month.slice(2, 4)}</p><p className="tabular-nums">{formatMoney(p.value, currency)}</p></div>)}</div>
      </div>;
    })}</div>
  </section>;
}
