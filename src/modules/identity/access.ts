import "server-only";
import { headers } from "next/headers";
import { getAuth } from "./auth";
import { db } from "@/infrastructure/database";
import { assertAccess, CASH_OPENING_MANAGER_ROLES, CASH_OPENING_PERMISSION, CUSTOMER_ARCHIVE_PERMISSION, CUSTOMER_ARCHIVE_ROLES, invoicePermissions, type Principal } from "./policy";
export async function getPrincipal(): Promise<Principal | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.user.id }, include: {
    roles: { include: { role: { include: { permissions: true } } } }, locations: true,
  } });
  if (!user) return null;
  const roles = user.roles.map(({ role }) => role.key);
  const permissions = invoicePermissions(roles, [...new Set(user.roles.flatMap(({ role }) => role.permissions.map(p => p.permissionKey)))])
    .filter(permission => permission !== CASH_OPENING_PERMISSION && permission !== CUSTOMER_ARCHIVE_PERMISSION);
  if (roles.some(role => CASH_OPENING_MANAGER_ROLES.includes(role))) permissions.push(CASH_OPENING_PERMISSION);
  if (roles.some(role => CUSTOMER_ARCHIVE_ROLES.includes(role))) permissions.push(CUSTOMER_ARCHIVE_PERMISSION);
  return { id: user.id, active: user.active,
    permissions,
    locationIds: user.locations.map(l => l.locationId) };
}
export async function requirePermission(permission: string, module?: string, locationId?: string) {
  const principal = await getPrincipal();
  const moduleEnabled = module ? (await db.moduleSetting.findUnique({ where: { key: module } }))?.enabled ?? false : undefined;
  return assertAccess(principal, permission, { moduleEnabled, locationId });
}
