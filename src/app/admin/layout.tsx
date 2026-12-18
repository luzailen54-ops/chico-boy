import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPrincipal } from "@/modules/identity/access";
import { assertAccess, ROUTES_MODULE } from "@/modules/identity/policy";
import { AccessError } from "@/shared/errors";
import { SignOut } from "./sign-out";
import { db } from "@/infrastructure/database";
import { AdminShell } from "./shell";
export const metadata: Metadata = { title: "Administración", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const principal = await getPrincipal();
  if (!principal) redirect("/login");
  try { assertAccess(principal, "admin.access"); }
  catch (error) { if (error instanceof AccessError) return <main className="mx-auto max-w-xl px-6 py-20"><h1 className="text-3xl font-bold">Acceso restringido</h1><p className="my-6 text-slate-500">Tu cuenta no tiene acceso a la administración.</p><SignOut/></main>; throw error; }
  const [company,user,routes]=await Promise.all([db.company.findUnique({where:{id:"main"},select:{name:true,branding:{select:{logoVersion:true}}}}),db.user.findUniqueOrThrow({where:{id:principal.id},select:{name:true}}),db.moduleSetting.findUnique({where:{key:ROUTES_MODULE},select:{enabled:true}})]);
  return <AdminShell routesEnabled={routes?.enabled??false} permissions={principal.permissions} businessName={company?.name??"Mi negocio"} logoVersion={company?.branding?.logoVersion??undefined} userName={user.name}>{children}</AdminShell>;
}
