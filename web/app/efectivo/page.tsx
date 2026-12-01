import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireOwner } from "@/lib/auth";
import { CashForm } from "./form";

export default function CashPage() {
  return <Suspense fallback={<p className="text-muted">Cargando…</p>}><Content /></Suspense>;
}
async function Content() {
  await connection(); await requireOwner();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <div className="mx-auto max-w-lg space-y-4"><div><h1 className="text-lg font-semibold">Cargar efectivo</h1><p className="text-sm text-muted">Pagaste vos</p></div><CashForm today={today} initialRequestId={randomUUID()} /></div>;
}
