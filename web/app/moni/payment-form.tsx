"use client";

import { useActionState } from "react";
import { recordMoniPayment } from "./actions";

export function PaymentForm({ accounts, today }: { accounts: { id: string; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState(recordMoniPayment, null);
  const field = "rounded-md border border-line bg-bg px-2 py-1.5";
  return <details className="rounded-xl border border-line bg-card p-4 text-sm">
    <summary className="cursor-pointer font-medium">Registrar pago en efectivo</summary>
    <form action={action} className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr_8rem_9rem]">
      <select name="direction" defaultValue="to-moni" className={field} aria-label="Quién pagó">
        <option value="to-moni">Le pagué a Moni</option>
        <option value="from-moni">Moni me pagó</option>
      </select>
      <select name="accountId" required className={field} aria-label="Cuenta">
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <input name="amount" required inputMode="decimal" placeholder="Monto" className={`${field} tabular-nums`} aria-label="Monto" />
      <input name="date" type="date" required defaultValue={today} max={today} className={field} aria-label="Fecha" />
      <input name="note" maxLength={200} placeholder="Nota (opcional)" className={`${field} sm:col-span-3`} aria-label="Nota" />
      <button disabled={pending} className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white disabled:opacity-40">{pending ? "Guardando…" : "Guardar pago"}</button>
    </form>
    {state && <p role="status" className={`mt-2 text-xs ${state.ok ? "text-pos" : "text-neg"}`}>{state.message}</p>}
    <p className="mt-2 text-xs text-muted">Las transferencias bancarias se marcan como «Pago con Moni» en Revisar al importar el extracto.</p>
  </details>;
}
