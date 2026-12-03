import { MONI_SETTLEMENT_START } from "@/lib/catalog";
import { formatMoney } from "@/lib/format";

type Detail = { date: string; currency: string; cents: number };
const PINK = "#ec4899";
const BLUE = "#3b82f6";

function recentMonths() {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: 6 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 6 + i, 1));
    return date.toISOString().slice(0, 7);
  });
}

export function BalanceHistory({ details }: { details: Detail[] }) {
  if (!details.length) return null;
  const months = recentMonths();
  const currencies = ["USD", "EUR"].filter((c) => details.some((d) => d.currency === c));
  return <section className="rounded-xl border border-line bg-card p-4">
    <h2 className="font-medium">Evolución del balance</h2>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: PINK }} />Le debés a Moni</span><span><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: BLUE }} />Moni te debe</span></div>
    <p className="mt-2 text-xs text-muted">Saldo al final de cada mes; el mes actual muestra el saldo hasta hoy. El registro comienza el 01/10/26.</p>
    <div className="mt-4 grid gap-5 md:grid-cols-2">{currencies.map((currency) => {
      const points = months.map((month) => ({ month, value: month < MONI_SETTLEMENT_START.slice(0, 7) ? null : details.filter((d) => d.currency === currency && d.date.slice(0, 7) <= month).reduce((sum, d) => sum + d.cents, 0) / 100 }));
      const values = points.flatMap((p) => p.value === null ? [] : [p.value]);
      if (!values.length) return null;
      const min = Math.min(0, ...values);
      const max = Math.max(0, ...values);
      const range = max - min || 1;
      const x = (i: number) => 12 + i * 276 / 5;
      const y = (v: number) => 12 + (max - v) * 96 / range;
      const color = (v: number) => v < 0 ? PINK : BLUE;
      return <div key={currency}><p className="mb-2 text-sm font-medium">{currency}</p>
        <svg viewBox="0 0 300 120" className="h-32 w-full overflow-visible" role="img" aria-label={`Evolución del balance en ${currency}`}>
          <line x1="12" x2="288" y1={y(0)} y2={y(0)} stroke="var(--line)" strokeDasharray="4 4" />
          {points.slice(1).flatMap((point, index) => {
            const previous = points[index];
            if (previous.value === null || point.value === null) return [];
            const x1 = x(index), x2 = x(index + 1), v1 = previous.value, v2 = point.value;
            if (v1 * v2 < 0) {
              const crossing = x1 + (x2 - x1) * Math.abs(v1) / (Math.abs(v1) + Math.abs(v2));
              return [<line key={`${point.month}-a`} x1={x1} y1={y(v1)} x2={crossing} y2={y(0)} stroke={color(v1)} strokeWidth="3" />, <line key={`${point.month}-b`} x1={crossing} y1={y(0)} x2={x2} y2={y(v2)} stroke={color(v2)} strokeWidth="3" />];
            }
            return [<line key={point.month} x1={x1} y1={y(v1)} x2={x2} y2={y(v2)} stroke={color(v1 || v2)} strokeWidth="3" />];
          })}
          {points.map((p, i) => p.value === null ? null : <circle key={p.month} cx={x(i)} cy={y(p.value)} r="4" fill={color(p.value)}><title>{`${p.month.slice(5)}/${p.month.slice(2, 4)}: ${p.value < 0 ? "Le debés a Moni" : p.value > 0 ? "Moni te debe" : "Están a mano"} ${formatMoney(Math.abs(p.value), currency)}`}</title></circle>)}
        </svg>
        <div className="mt-2 grid grid-cols-6 gap-1 text-center text-xs text-muted">{points.map((p) => <div key={p.month}><p>{p.month.slice(5)}/{p.month.slice(2, 4)}</p><p className="tabular-nums" style={p.value === null ? undefined : { color: color(p.value) }}>{p.value === null ? "—" : formatMoney(Math.abs(p.value), currency)}</p></div>)}</div>
      </div>;
    })}</div>
  </section>;
}
