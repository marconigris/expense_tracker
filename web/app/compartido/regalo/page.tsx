import { Suspense } from "react";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { seenGift } from "../actions";

export default function GiftPage() {
  return <Suspense fallback={null}><Gift /></Suspense>;
}

async function Gift() {
  await connection(); await requireUser();
  return <div className="mx-auto max-w-md space-y-4 pb-8">
    {/* eslint-disable-next-line @next/next/no-img-element -- served by an authenticated route, not /public */}
    <img src="/compartido/regalo/imagen" alt="Ticket de regalo: Modo Extremo, salida privada en Yamaha Raptor 700 en Jarabacoa. ¡Feliz cumple, Chetta!" className="w-full rounded-2xl shadow-lg" />
    <form action={seenGift}><button className="w-full rounded-xl bg-accent p-4 text-center text-sm font-medium text-white">Ir a mis finanzas</button></form>
  </div>;
}
