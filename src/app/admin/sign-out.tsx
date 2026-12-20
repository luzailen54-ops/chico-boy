"use client";
import { authClient } from "@/modules/identity/client";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function SignOut() {
  const router = useRouter(); const [error, setError] = useState(false);
  return <div><button className="rounded-lg border border-slate-300 px-4 py-2 text-sm" onClick={async () => { try { const result = await authClient.signOut(); if(result.error) { setError(true); return; } localStorage.removeItem("route-cash-active-user"); localStorage.removeItem("route-cash-last-route"); router.replace("/login"); router.refresh(); } catch { setError(true); } }}>Cerrar sesión</button>{error && <p role="alert" className="mt-2 text-xs text-red-700">No se pudo cerrar la sesión. Intenta nuevamente.</p>}</div>;
}
