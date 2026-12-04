import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./form";
export const metadata: Metadata = { title: "Acceso administrativo", robots: { index: false, follow: false } };
export default async function LoginPage({searchParams}:{searchParams:Promise<{passwordChanged?:string}>}) {
 const q=await searchParams;
  return <main className="admin-login"><div className="login-card"><Link href="/" className="login-brand"><span className="brand-symbol">CB<span/></span><span>CHICO BOY<small>GESTIÓN COMERCIAL</small></span></Link><span className="eyebrow">TU NEGOCIO, EN UN SOLO LUGAR</span><h1>Bienvenido de vuelta.</h1><p className="login-description">Accede a tu caja, inventario y ventas.</p>{q.passwordChanged&&<p role="status" className="my-4 text-teal-700">Contraseña actualizada. Entra con tu nueva contraseña.</p>}<LoginForm/><details className="mt-5 text-sm"><summary>Olvidé la contraseña del superadministrador</summary><p className="mt-3">En el equipo servidor, cierra Chico Boy y ejecuta RECUPERAR-SUPERADMIN.cmd con tu código privado de recuperación. El código se genera previamente en Mi cuenta. No requiere internet.</p></details></div><p className="login-footer">Chico Boy POS · República Dominicana</p></main>;
}
