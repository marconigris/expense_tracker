"use server";

import { and, desc, eq, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requirePartner } from "@/lib/auth";
import { db, t } from "@/lib/db";
import { ensureRates } from "@/lib/fx";
import { isPartnerExpenseSpace, PARTNER_AREAS, partnerArea, partnerSplit, validatePartnerExpense } from "@/lib/partner-input";

export type EditResult = { ok: boolean; message: string };

export async function editPartnerExpense(_previous: EditResult | null, form: FormData): Promise<EditResult> {
  const user = await requirePartner();
  try {
    const id = String(form.get("id") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Gasto inválido.");
    const amountText = String(form.get("amount") ?? "").trim().replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/.test(amountText)) throw new Error("Ingresá un monto válido.");
    const expense = validatePartnerExpense({ date: String(form.get("date") ?? ""), description: String(form.get("description") ?? ""), amount: Number(amountText), currency: String(form.get("currency") ?? "") });
    const area = partnerArea(String(form.get("area") ?? ""));
    const percent = Number(form.get("percent"));
    if (form.get("percent") == null || ![0, 50, 100].includes(percent)) throw new Error("Elegí un reparto válido.");
    const [existing] = await db.select().from(t.partnerExpenses).where(and(eq(t.partnerExpenses.id, id), eq(t.partnerExpenses.userId, user.id))).limit(1);
    if (!existing) throw new Error("No encontramos ese gasto.");
    if (!Number.isFinite(Number(existing.amount)) || Number(existing.amount) >= 0) throw new Error("No podés modificar este movimiento.");

    let amountUsd: string;
    let amountEur: string;
    if (expense.date === existing.date && expense.currency === existing.currency) {
      const ratio = expense.amount / Math.abs(Number(existing.amount));
      amountUsd = (Number(existing.amountUsd) * ratio).toFixed(2);
      amountEur = (Number(existing.amountEur) * ratio).toFixed(2);
    } else {
      await ensureRates([expense.currency, "EUR"], expense.date, expense.date).catch(() => undefined);
      async function rate(currency: string) {
        if (currency === "USD") return 1;
        const [fx] = await db.select().from(t.fxRates).where(and(eq(t.fxRates.currency, currency), lte(t.fxRates.date, expense.date))).orderBy(desc(t.fxRates.date)).limit(1);
        if (!fx || !Number.isFinite(Number(fx.usdPerUnit)) || Number(fx.usdPerUnit) <= 0 || Date.parse(`${expense.date}T00:00:00Z`) - Date.parse(`${fx.date}T00:00:00Z`) > 7 * 86400_000) throw new Error(`Falta cotización de ${currency} para esa fecha.`);
        return Number(fx.usdPerUnit);
      }
      const usd = -expense.amount * await rate(expense.currency);
      amountUsd = usd.toFixed(2);
      amountEur = (expense.currency === "EUR" ? -expense.amount : usd / await rate("EUR")).toFixed(2);
    }

    await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(t.partnerExpenses).where(and(eq(t.partnerExpenses.id, id), eq(t.partnerExpenses.userId, user.id))).for("update");
      if (!locked || locked.date !== existing.date || locked.currency !== existing.currency || locked.amount !== existing.amount || locked.amountUsd !== existing.amountUsd || locked.amountEur !== existing.amountEur || locked.description !== existing.description || locked.area !== existing.area || locked.transactionId !== existing.transactionId) throw new Error("El gasto cambió. Volvé a abrirlo.");
      let oldTransaction: typeof t.transactions.$inferSelect | undefined;
      if (locked.transactionId) {
        [oldTransaction] = await tx.select().from(t.transactions).where(and(eq(t.transactions.id, locked.transactionId), eq(t.transactions.createdBy, user.id), eq(t.transactions.paidBy, "moni"), eq(t.transactions.kind, "normal"), eq(t.transactions.status, "confirmed"))).for("update");
        if (!oldTransaction || oldTransaction.accountId !== null || oldTransaction.recognitionDate !== null || oldTransaction.amount !== locked.amount || oldTransaction.currency !== locked.currency) throw new Error("No podés modificar este movimiento.");
        const prior = await tx.select().from(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, locked.transactionId));
        if (prior.length) {
          const total = prior.reduce((sum, a) => sum + Math.round(Number(a.amount) * 100), 0);
          const marco = prior.filter((a) => a.owner === "marco").reduce((sum, a) => sum + Math.round(Number(a.amount) * 100), 0);
          if (total !== Math.round(Number(locked.amount) * 100) || prior.some((a) => a.owner !== "marco" && a.owner !== "moni") || ![0, 50, 100].some((p) => Math.round(Number(partnerSplit(Math.abs(Number(locked.amount)), p).marco) * 100) === marco)) throw new Error("No podés modificar este movimiento: tiene un reparto especial.");
        }
      }
      const slug = PARTNER_AREAS[area];
      const [space] = slug ? await tx.select().from(t.entities).where(eq(t.entities.slug, slug)) : [];
      if (slug && (!space || !isPartnerExpenseSpace(space) || space.kind !== "household")) throw new Error("Elegí una categoría válida.");
      const values = { date: expense.date, description: expense.description, amount: (-expense.amount).toFixed(2), currency: expense.currency, amountUsd, amountEur };
      let transactionId = locked.transactionId;
      if (!space && transactionId) {
        await tx.update(t.partnerExpenses).set({ transactionId: null }).where(and(eq(t.partnerExpenses.id, id), eq(t.partnerExpenses.userId, user.id)));
        await tx.delete(t.transactions).where(eq(t.transactions.id, transactionId));
        transactionId = null;
      } else if (space) {
        if (transactionId) {
          await tx.update(t.transactions).set({ ...values, entityId: space.id }).where(eq(t.transactions.id, transactionId));
          await tx.delete(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, transactionId));
        } else {
          const [created] = await tx.insert(t.transactions).values({ ...values, accountId: null, kind: "normal", entityId: space.id, category: "Otros", status: "confirmed", paidBy: "moni", suggestedBy: "manual", createdBy: user.id, dedupeKey: locked.dedupeKey, notes: "Gasto de Moni corregido desde su vista." }).returning({ id: t.transactions.id });
          transactionId = created.id;
        }
        const split = partnerSplit(expense.amount, percent);
        await tx.insert(t.transactionAllocations).values([{ transactionId, owner: "marco", amount: split.marco }, { transactionId, owner: "moni", amount: split.moni }]);
      }
      await tx.update(t.partnerExpenses).set({ ...values, area, transactionId }).where(and(eq(t.partnerExpenses.id, id), eq(t.partnerExpenses.userId, user.id)));
    });
    for (const path of ["/", "/moni", "/patrimonio", "/compartido", "/compartido/importar", `/compartido/gastos/${id}`]) revalidatePath(path);
    return { ok: true, message: "Gasto corregido." };
  } catch (error) {
    const message = error instanceof Error && /^(Ingresá|Elegí|Revisá|Falta|No encontr|No podés|El gasto cambió)/.test(error.message) ? error.message : "No pudimos corregir el gasto. Probá de nuevo.";
    return { ok: false, message };
  }
}
