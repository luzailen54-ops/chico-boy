"use client";
import { useState } from "react";
export function AddToCart({ id, name, disabled = false }: { id: string; name: string; disabled?: boolean }) {
  const [message, setMessage] = useState("");
  return <div><button disabled={disabled} className="w-full rounded-lg bg-yellow-400 p-3 font-bold text-black disabled:bg-zinc-800 disabled:text-zinc-500" onClick={() => {
    try { const items: { id: string; name: string; quantity: number }[] = JSON.parse(localStorage.getItem("chicoboy-cart") ?? "[]"); const item = items.find(i => i.id === id); if(item) item.quantity = Math.min(99, item.quantity+1); else items.push({ id, name, quantity: 1 }); localStorage.setItem("chicoboy-cart", JSON.stringify(items)); setMessage("Agregado a tu pedido"); }
    catch { setMessage("No se pudo guardar. Habilita el almacenamiento del navegador."); }
  }}>{disabled ? "Agotado" : "Agregar al pedido"}</button><p role="status" className="mt-2 min-h-5 text-xs text-yellow-300">{message}</p></div>;
}
