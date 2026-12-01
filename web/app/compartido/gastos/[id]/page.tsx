import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { requirePartner } from "@/lib/auth";
import { db, t } from "@/lib/db";
import { PARTNER_AREAS, partnerSplit } from "@/lib/partner-input";
import { EditExpenseForm } from "./form";

export default function EditExpensePage({ params }: PageProps<"/compartido/gastos/[id]">) {
  return <Suspense fallback={<p className="text-muted">Cargando gasto…</p>}><Content params={params} /></Suspense>;
}
async function Content({ params }: Pick<PageProps<"/compartido/gastos/[id]">, "params">) {
  await connection(); const user = await requirePartner(); const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <p>Gasto no encontrado.</p>;
  const [row] = await db.select().from(t.partnerExpenses).where(and(eq(t.partnerExpenses.id, id), eq(t.partnerExpenses.userId, user.id))).limit(1);
  if (!row) return <p>Gasto no encontrado.</p>;
  let percent = 50;
  if (row.transactionId) {
    const allocations = await db.select().from(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, row.transactionId));
    if (allocations.length) {
      const marco = allocations.filter((a) => a.owner === "marco").reduce((n, a) => n + Math.round(Number(a.amount) * 100), 0);
      const total = allocations.reduce((n, a) => n + Math.round(Number(a.amount) * 100), 0);
      const match = [0, 50, 100].find((p) => Math.round(Number(partnerSplit(Math.abs(Number(row.amount)), p).marco) * 100) === marco);
      if (match == null || total !== Math.round(Number(row.amount) * 100) || allocations.some((a) => a.owner !== "marco" && a.owner !== "moni")) return <p className="text-sm">Este gasto tiene un reparto especial y todavía no se puede editar acá. <Link href="/compartido" className="text-accent">Volver</Link></p>;
      percent = match;
    }
  }
  if (!Object.hasOwn(PARTNER_AREAS, row.area)) return <p>Este gasto tiene una categoría que todavía no se puede editar.</p>;
  return <div className="mx-auto max-w-lg space-y-4"><h1 className="text-lg font-semibold">Corregir gasto</h1><EditExpenseForm expense={{ id: row.id, description: row.description, amount: Math.abs(Number(row.amount)).toFixed(2), currency: row.currency, date: row.date, area: row.area, percent }} /></div>;
}
