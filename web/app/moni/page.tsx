import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { requireOwner } from "@/lib/auth";
import { formatDate, formatMoney, formatMoneyInText } from "@/lib/format";
import { and, asc, eq } from "drizzle-orm";
import { MONI_SETTLEMENT_START } from "@/lib/catalog";
import { moniStatement } from "@/lib/moni-statement";
import { db, t } from "@/lib/db";
import { sharedReport } from "@/lib/shared-report";
import { BalanceHistory } from "./balance-history";
import { PaymentForm } from "./payment-form";

export default function MoniPage() {
  return <Suspense fallback={<p className="text-muted">Calculando balance…</p>}><Content /></Suspense>;
}
function balance(cents: number, currency: string) {
  return `${cents > 0 ? "Moni te debe" : cents < 0 ? "Le debés a Moni" : "Están a mano"}${cents ? ` ${formatMoney(Math.abs(cents) / 100, currency)} ${currency}` : ""}`;
}
/** What a month added to the balance, in words: positive cents move it towards Marco. */
function change(cents: number, currency: string) {
  return cents ? `${cents < 0 ? "A favor de Moni" : "A tu favor"} ${formatMoney(Math.abs(cents) / 100, currency)} ${currency}` : "Sin movimientos";
}
/** A payment is described by who paid, not by who owes: paying Moni lowers what Marco owes her. */
function paid(cents: number, currency: string) {
  return `${cents > 0 ? "Le pagaste a Moni" : "Moni te pagó"} ${formatMoney(Math.abs(cents) / 100, currency)} ${currency}`;
}
async function Content() {
  await connection(); await requireOwner();
  const [data, cashAccounts] = await Promise.all([sharedReport(),
    db.select({ id: t.accounts.id, name: t.accounts.name }).from(t.accounts).where(and(eq(t.accounts.active, true), eq(t.accounts.kind, "cash"))).orderBy(asc(t.accounts.name))]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
  const payments = data.details.filter((row) => row.payment);
  const statements = moniStatement(data.details, MONI_SETTLEMENT_START, today.slice(0, 7));
  return <div className="space-y-5">
    <div><h1 className="text-lg font-semibold">Balance con Moni</h1><p className="text-sm text-muted">Desde el 01/10/26 · incluye saldos anteriores incorporados</p></div>
    <section className="hero rounded-2xl p-5"><p className="text-sm opacity-80">Balance por moneda</p>
      {data.totals.length ? data.totals.map((v) => <p key={v.currency} className="mt-2 text-xl font-semibold tabular-nums">{balance(v.cents, v.currency)}</p>) : <p className="mt-2 text-xl font-semibold">Están a mano</p>}
    </section>
    {data.pendingSinceCutoff > 0 && <Link href="/revisar" className="block rounded-xl border border-warn/40 bg-card p-3 text-sm">Saldo parcial: hay {data.pendingSinceCutoff} movimientos desde octubre sin revisar que podrían modificarlo →</Link>}
    {data.needsReview > 0 && <p className="rounded-xl border border-warn/40 bg-card p-3 text-sm">Hay {data.needsReview} movimientos compartidos que necesitan aclaración y no se incluyeron en el balance.</p>}
    {statements.map((st) => <section key={st.currency} className="rounded-xl border border-line bg-card p-4 text-sm"><h2 className="mb-2 font-medium">Balance en {st.currency}</h2>
      {st.lines.map((line, i) => <div key={line.label} className="flex flex-wrap justify-between gap-2 border-b border-line py-2">
        <span>{line.label}</span>
        <span className="text-right tabular-nums">{i === 0 ? balance(line.cents, st.currency) : change(line.cents, st.currency)}
          {i > 0 && <span className="block text-xs text-muted">{balance(line.running, st.currency)}</span>}</span>
      </div>)}
      <div className="flex flex-wrap justify-between gap-2 pt-2 font-medium"><span>Balance actual</span><span className="tabular-nums">{balance(st.total, st.currency)}</span></div>
    </section>)}
    <BalanceHistory details={data.details} />
    <PaymentForm accounts={cashAccounts} today={today} />
    {payments.length > 0 && <section className="rounded-xl border border-line bg-card p-4 text-sm"><h2 className="mb-2 font-medium">Pagos entre ustedes</h2>
      {payments.map((row) => <div key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-line py-2 last:border-0"><span>{formatDate(row.date)}{row.notes ? <span className="text-muted"> · {row.notes}</span> : null}</span><span className="tabular-nums">{paid(row.cents, row.currency)}</span></div>)}
    </section>}
    <section className="overflow-hidden rounded-xl border border-line bg-card"><h2 className="border-b border-line px-4 py-3 font-medium">Movimientos incluidos</h2>
      {data.details.length === 0 ? <p className="p-4 text-sm text-muted">No hay movimientos con saldo pendiente.</p> : <div className="divide-y divide-line">{data.details.map((row) => <div key={row.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"><div><p>{formatMoneyInText(row.description)}</p><p className="text-xs text-muted">{formatDate(row.date)} · {row.entity} · {row.kind === "opening" ? "Saldo anterior" : row.kind === "settlement" ? (row.payment ? "Pago" : "Liquidación") : `${row.amount < 0 ? "pagó" : "cobró"} ${row.paidBy === "marco" ? "Marco" : "Moni"}`} · {formatMoney(Math.abs(row.amount), row.originalCurrency)} {row.originalCurrency}</p>{(row.entityKind === "payable" || row.kind === "opening") && row.notes && <p className="mt-1 max-w-xl text-xs text-muted">{formatMoneyInText(row.notes)}</p>}</div><span className="text-right tabular-nums">{row.kind === "settlement" ? paid(row.cents, row.currency) : balance(row.cents, row.currency)}</span></div>)}</div>}
    </section>
  </div>;
}
