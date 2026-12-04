"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/modules/identity/client";
export function LoginForm() {
  const router = useRouter(); const [error, setError] = useState(""); const [pending, setPending] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError("");
    const data = new FormData(event.currentTarget);
    try {
      const result = await authClient.signIn.email({ email: String(data.get("email")), password: String(data.get("password")), rememberMe: false });
      if (result.error) { setError("No se pudo iniciar sesión. Revisa tus datos o intenta más tarde."); return; }
      router.replace("/admin"); router.refresh();
    } catch { setError("No se pudo conectar con el servidor. Intenta nuevamente."); }
    finally { setPending(false); }
  }
  const field = "mt-2 w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-slate-900";
  return <form onSubmit={submit} className="space-y-5"><label className="block text-sm">Correo electrónico<input name="email" type="email" autoComplete="username" required maxLength={254} className={field}/></label><label className="block text-sm">Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={128} className={field}/></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={pending} className="w-full rounded-lg bg-teal-700 px-5 py-3 font-bold text-white disabled:opacity-60">{pending ? "Ingresando…" : "Iniciar sesión"}</button><p className="text-xs leading-6 text-slate-500">Las cuentas son habilitadas por la administración. Si necesitas acceso, contacta al responsable del sistema.</p></form>;
}
