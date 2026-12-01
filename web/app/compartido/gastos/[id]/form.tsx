"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { DateInput } from "@/app/date-input";
import { PARTNER_AREA_LABELS, PRIVATE_PARTNER_AREAS } from "@/lib/partner-areas";
import { editPartnerExpense } from "./actions";

type Expense = { id: string; description: string; amount: string; currency: string; date: string; area: string; percent: number };

export function EditExpenseForm({ expense }: { expense: Expense }) {
  const [result, action, pending] = useActionState(editPartnerExpense, null);
  const [area, setArea] = useState(expense.area);
  const [percent, setPercent] = useState(String(expense.percent));
  const [dirty, setDirty] = useState(false);
  const input = "block w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm";
  const currencies = [...new Set([expense.currency, "USD", "EUR"])];
  return <form action={action} onChange={() => setDirty(true)} onSubmit={() => setDirty(false)} className="space-y-3 rounded-xl border border-line bg-card p-4">
    <input type="hidden" name="id" value={expense.id} />
    <label className="block text-sm"><span className="text-muted">Descripción</span><input name="description" maxLength={250} defaultValue={expense.description} required className={input} /></label>
    <div className="grid grid-cols-2 gap-3"><label className="text-sm"><span className="text-muted">Monto</span><input name="amount" inputMode="decimal" defaultValue={expense.amount} required className={input} /></label><label className="text-sm"><span className="text-muted">Moneda</span><select name="currency" defaultValue={expense.currency} className={input}>{currencies.map((c) => <option key={c} value={c}>{c}</option>)}</select></label></div>
    <label className="block text-sm"><span className="text-muted">Fecha (DD/MM/AA)</span><DateInput name="date" defaultValue={expense.date} className={input} /></label>
    <label className="block text-sm"><span className="text-muted">Categoría</span><select name="area" value={area} onChange={(e) => setArea(e.target.value)} className={input}>{Object.entries(PARTNER_AREA_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
    {PRIVATE_PARTNER_AREAS.includes(area) ? <><input type="hidden" name="percent" value="50" /><p className="text-xs text-muted">Solo aparece en tu vista y no cambia el balance con Marco.</p></> : <label className="block text-sm"><span className="text-muted">Reparto</span><select name="percent" value={percent} onChange={(e) => setPercent(e.target.value)} className={input}><option value="50">Mitad cada uno</option><option value="100">100% Marco</option><option value="0">100% Moni</option></select></label>}
    <button disabled={pending} className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">{pending ? "Guardando…" : "Guardar corrección"}</button>
    {result && !dirty && <p role="status" className={`text-sm ${result.ok ? "text-pos" : "text-neg"}`}>{result.message}</p>}
    <Link href="/compartido" className="inline-block text-sm text-accent">Volver a tus gastos</Link>
  </form>;
}
