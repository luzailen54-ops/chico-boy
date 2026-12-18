import { AccessError } from "@/shared/errors";
export const ROLE_DEFINITIONS = {
  SUPERADMIN: { name: "Superadministrador", permissions: ["admin.access", "settings.manage", "identity.manage", "catalog.read", "catalog.manage", "inventory.read", "inventory.manage", "inventory.writeoff", "inventory.all", "orders.manage", "imports.manage", "audit.read", "sales.use", "sales.read", "sales.cancel", "reports.read", "accounting.read", "pricing.manage", "customers.manage", "sales.approve", "sales.discount.manual", "sales.price.manual", "sales.wholesale.override"] },
  ADMIN: { name: "Administrador", permissions: ["admin.access", "settings.manage", "identity.manage", "catalog.read", "catalog.manage", "inventory.read", "inventory.manage", "inventory.writeoff", "inventory.all", "orders.manage", "imports.manage", "audit.read", "sales.use", "sales.read", "sales.cancel", "reports.read", "accounting.read", "pricing.manage", "customers.manage", "sales.approve", "sales.discount.manual", "sales.price.manual", "sales.wholesale.override"] },
  CATALOG_MANAGER: { name: "Gestor de catálogo", permissions: ["admin.access", "catalog.read", "catalog.manage", "orders.manage", "imports.manage"] },
  INVENTORY_MANAGER: { name: "Encargado de inventario", permissions: ["admin.access", "catalog.read", "inventory.read", "inventory.manage"] },
  SUPERVISOR: { name: "Supervisor", permissions: ["admin.access","catalog.read","inventory.read","sales.use","sales.read","sales.cancel","sales.approve","sales.discount.manual","sales.price.manual","sales.wholesale.override","customers.manage"] },
  CASHIER: { name: "Cajero", permissions: ["admin.access", "catalog.read", "inventory.read", "sales.use"] },
  ROUTE_SELLER: { name: "Vendedor de ruta", permissions: ["admin.access", "routes.use"] },
  CREDIT_MANAGER: { name: "Encargado de créditos", permissions: ["admin.access", "catalog.read"] },
} as const;
export const ROUTES_MODULE = "routes";
export const ROUTES_USE = "routes.use";
export const ROUTES_MANAGE = "routes.manage";
export const ROUTES_MANAGER_ROLES = ["SUPERADMIN", "ADMIN"];

export function isRouteOnly(permissions:readonly string[]){
  return permissions.includes(ROUTES_USE)&&!permissions.some(permission=>[
    "inventory.read","inventory.manage","inventory.writeoff","catalog.manage","sales.use","customers.manage",
    "orders.manage","imports.manage","reports.read","accounting.read","settings.manage","identity.manage",
  ].includes(permission));
}
export type Principal = { id: string; active: boolean; permissions: string[]; locationIds: string[]; blockedModules?:string[] };
export function assertAccess(principal: Principal | null, permission: string, options: { moduleEnabled?: boolean; locationId?: string } = {}) {
  if (!principal) throw new AccessError(401, "Debes iniciar sesión.");
  if (!principal.active || !principal.permissions.includes(permission) || options.moduleEnabled === false) {
    throw new AccessError(403, "No tienes permiso para esta operación.");
  }
  if (options.locationId && !principal.permissions.includes("inventory.all") && !principal.locationIds.includes(options.locationId)) {
    throw new AccessError(403, "Ubicación no autorizada.");
  }
  return principal;
}

export const INVOICE_MANAGER_ROLES=["SUPERADMIN","ADMIN","SUPERVISOR"];
export function invoicePermissions(roles:string[],permissions:string[]){return permissions.filter(permission=>permission!=="sales.cancel"||roles.some(role=>INVOICE_MANAGER_ROLES.includes(role)));}

export const CASH_OPENING_PERMISSION = "cash.prepare";
export const CASH_OPENING_MANAGER_ROLES = ["SUPERADMIN", "ADMIN", "SUPERVISOR"];
export const CUSTOMER_DELETE_PERMISSION = "customers.delete";
export const CUSTOMER_DELETE_ROLES = ["SUPERADMIN", "ADMIN", "SUPERVISOR"];
