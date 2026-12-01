"use client";

import { useActionState, useState } from "react";
import { addCashExpense } from "./actions";
import { DateInput } from "@/app/date-input";

export function CashForm({ today, initialRequestId }: { today: string; initialRequestId: string }) {
  const [result, action, pending] = useActionState(addCashExpense, null);
  const [area, setArea] = useState("cabarete");
  const input = "block w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm";
  const requestId = result?.requestId ?? initialRequestId;
  return <form key={requestId} action={action} className="space-y-3 rounded-xl border border-line bg-card p-4">
    <input type="hidden" name="requestId" value={requestId} />
    <label className="block text-sm"><span className="text-muted">Descripción</span><input name="description" maxLength={250} required className={input} placeholder="Ej. supermercado" /></label>
    <div className="grid grid-cols-2 gap-3"><label className="text-sm"><span className="text-muted">Monto</span><input name="amount" inputMode="decimal" required className={input} placeholder="0" /></label><label className="text-sm"><span className="text-muted">Moneda</span><select name="currency" defaultValue="USD" className={input}><option value="USD">USD</option><option value="EUR">EUR</option></select></label></div>
    <label className="block text-sm"><span className="text-muted">Fecha (DD/MM/AA)</span><DateInput name="date" defaultValue={today} className={input} /></label>
    <label className="block text-sm"><span className="text-muted">Categoría</span><select name="area" value={area} onChange={(e) => setArea(e.target.value)} className={input}><option value="cabarete">Cabarete</option><option value="brasil">Brasil</option><option value="europa">Europa</option><option value="personal">Personal</option></select></label>
    {area === "personal" ? <input type="hidden" name="percent" value="100" /> : <label className="block text-sm"><span className="text-muted">Reparto</span><select name="percent" defaultValue="50" className={input}><option value="50">Mitad cada uno</option><option value="100">100% Marco</option><option value="0">100% Moni</option></select></label>}
    <button disabled={pending} className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">{pending ? "Guardando…" : "Guardar gasto"}</button>
    {result && <p role="status" className={`text-sm ${result.ok ? "text-pos" : "text-neg"}`}>{result.message}</p>}
  </form>;
}
