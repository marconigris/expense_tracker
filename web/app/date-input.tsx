"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";

/** Keep the submitted ISO date unambiguous while displaying DD/MM/YY on every device. */
export function DateInput({ name, defaultValue = "", className }: { name: string; defaultValue?: string; className?: string }) {
  const [value, setValue] = useState(defaultValue ? formatDate(defaultValue) : "");
  const match = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(value);
  const iso = match ? `20${match[3]}-${match[2]}-${match[1]}` : "";
  return <><input type="text" value={value} onChange={(e) => {
    const digits = e.target.value.replace(/\D/g, "");
    setValue([digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/"));
  }} inputMode="numeric" autoComplete="off" placeholder="DD/MM/AA" pattern="[0-9]{2}/[0-9]{2}/[0-9]{2}" title="Usá el formato DD/MM/AA" required className={className} /><input type="hidden" name={name} value={iso} /></>;
}
