"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";

export function StatementFileInput({ allowText = false }: { allowText?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const extensions = allowText ? /\.(csv|txt)$/i : /\.csv$/i;

  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setMessage("");
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const files = event.dataTransfer.files;
    if (!input.current) return;
    if (files.length !== 1 || !extensions.test(files[0].name)) {
      input.current.value = "";
      setMessage(`Elegí un solo archivo ${allowText ? "CSV o TXT" : "CSV"}.`);
      return;
    }
    input.current.files = files;
    setMessage(files[0].name);
  }

  return <div className="text-sm">
    <span className="text-muted">Extracto {allowText ? "CSV o TXT" : "CSV"}</span>
    <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    }} onDrop={drop} className={`relative mt-1 rounded-lg border border-dashed p-4 text-center focus-within:ring-2 focus-within:ring-accent ${dragging ? "border-accent bg-accent/10" : "border-line"}`}>
      <p className="font-medium">Arrastrá el archivo acá</p>
      <p className="mt-1 text-muted">o elegilo desde tu dispositivo</p>
      <label className="relative mt-3 inline-flex cursor-pointer rounded-lg border border-accent px-4 py-2 font-medium text-accent focus-within:ring-2 focus-within:ring-accent">
        Elegir archivo
        <input ref={input} name="file" type="file" accept={allowText ? ".csv,.txt" : ".csv"} required aria-label="Elegir extracto" onChange={(event) => setMessage(event.target.files?.[0]?.name ?? "")} onInvalid={() => setMessage("Elegí un archivo para importar.")} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
    <p className="mt-1 break-all text-xs text-muted" aria-live="polite">{message || "Ningún archivo seleccionado"}</p>
  </div>;
}
