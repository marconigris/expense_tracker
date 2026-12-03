"use server";

import { and, eq, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { MONI_PAYMENTS, MONI_SETTLEMENT_START } from "@/lib/catalog";
import { db, t } from "@/lib/db";
import { convert } from "@/lib/fx";
import { parsePayment } from "@/lib/moni-payment";

export type PaymentState = { ok: boolean; message: string } | null;

/**
 * Records a cash payment between Marco and Moni. It settles the balance with Moni and belongs to no shared space.
 * Only cash accounts are offered: bank transfers arrive with the statement and are marked in Revisar instead,
 * so they are never counted twice.
 */
export async function recordMoniPayment(_prev: PaymentState, form: FormData): Promise<PaymentState> {
  const user = await requireOwner();
  const today = new Date().toISOString().slice(0, 10);
  const parsed = parsePayment({
    direction: String(form.get("direction") ?? ""), amount: String(form.get("amount") ?? ""), date: String(form.get("date") ?? ""),
    note: String(form.get("note") ?? ""), start: MONI_SETTLEMENT_START, today,
  });
  if (!parsed.ok) return { ok: false, message: parsed.error };
  const { amount, date, note } = parsed;
  const [account] = await db.select().from(t.accounts).where(eq(t.accounts.id, String(form.get("accountId") ?? "")));
  if (!account || !account.active || account.kind !== "cash") return { ok: false, message: "Elegí una cuenta de efectivo." };
  const [entity] = await db.select().from(t.entities).where(eq(t.entities.slug, MONI_PAYMENTS));
  if (!entity) return { ok: false, message: "Falta la entidad de pagos con Moni." };
  const fx = await convert(amount, account.currency, date);
  if (account.currency !== "EUR" && account.currency !== "USD" && fx.amountUsd == null) return { ok: false, message: `No hay cotización de ${account.currency} para esa fecha.` };
  // A double click must not record the same payment twice.
  const [recent] = await db.select({ n: sql<number>`count(*)::int` }).from(t.transactions).where(and(eq(t.transactions.entityId, entity.id),
    eq(t.transactions.accountId, account.id), eq(t.transactions.date, date), eq(t.transactions.amount, amount.toFixed(2)), gte(t.transactions.createdAt, new Date(Date.now() - 120_000))));
  if (recent.n) return { ok: false, message: "Ese pago ya se registró recién." };
  await db.insert(t.transactions).values({
    accountId: account.id, date, amount: amount.toFixed(2), currency: account.currency, amountUsd: fx.amountUsd, amountEur: fx.amountEur,
    description: amount < 0 ? "Pago a Moni" : "Pago de Moni", notes: note || null, kind: "settlement", entityId: entity.id,
    status: "confirmed", paidBy: "marco", suggestedBy: "manual", confidence: 1, createdBy: user.id,
  });
  for (const path of ["/moni", "/compartido", "/", "/patrimonio"]) revalidatePath(path);
  return { ok: true, message: "Pago registrado." };
}
