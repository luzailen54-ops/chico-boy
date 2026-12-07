"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/modules/identity/client";
export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError("");
    const data = new FormData(event.currentTarget);
    const identifier = String(data.get("identifier")).trim().toLowerCase();
    const credentials = { password: String(data.get("password")), rememberMe: false };
    try {
      const result = identifier.includes("@")
        ? await authClient.signIn.email({ ...credentials, email: identifier })
        : await authClient.signIn.username({ ...credentials, username: identifier });
      if (result.error) { setError("No se pudo iniciar sesión. Revisa tus datos o intenta más tarde."); return; }
      router.replace("/admin"); router.refresh();
    } catch { setError("No se pudo conectar con el servidor. Intenta nuevamente."); }
    finally { setPending(false); }
  }
  const field = "mt-2 w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-slate-900";
  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block text-sm">
        Correo electrónico o nombre de usuario
        <input name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} className={field} />
      </label>
      <div>
        <label htmlFor="login-password" className="block text-sm">Contraseña</label>
        <div className="relative">
          <input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required maxLength={128} className={field + " pr-14"} />
          <button type="button" aria-controls="login-password" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={() => setShowPassword(visible => !visible)} className="absolute right-1 bottom-1 flex h-12 w-12 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
              <circle cx="12" cy="12" r="2.5" />
              {showPassword && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={pending} className="w-full rounded-lg bg-teal-700 px-5 py-3 font-bold text-white disabled:opacity-60">{pending ? "Ingresando…" : "Iniciar sesión"}</button>
      <p className="text-xs leading-6 text-slate-500">Las cuentas son habilitadas por la administración. Si necesitas acceso, contacta al responsable del sistema.</p>
    </form>
  );
}
