import "server-only";
import { headers } from "next/headers";
import { getAuth } from "./auth";
import { db } from "@/infrastructure/database";
import { assertAccess, invoicePermissions, type Principal } from "./policy";
export async function getPrincipal(): Promise<Principal | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.user.id }, include: {
    roles: { include: { role: { include: { permissions: true } } } }, locations: true,
  } });
  if (!user) return null;
  return { id: user.id, active: user.active,
    permissions: invoicePermissions(user.roles.map(r=>r.role.key),[...new Set(user.roles.flatMap(r => r.role.permissions.map(p => p.permissionKey)))]),
    locationIds: user.locations.map(l => l.locationId) };
}
export async function requirePermission(permission: string, module?: string, locationId?: string) {
  const principal = await getPrincipal();
  const moduleEnabled = module ? (await db.moduleSetting.findUnique({ where: { key: module } }))?.enabled ?? false : undefined;
  return assertAccess(principal, permission, { moduleEnabled, locationId });
}
