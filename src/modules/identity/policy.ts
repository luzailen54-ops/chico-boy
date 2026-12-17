import { AccessError } from "@/shared/errors";
export const ROLE_DEFINITIONS = {
  SUPERADMIN: { name: "Superadministrador", permissions: ["admin.access", "settings.manage", "identity.manage", "catalog.read", "catalog.manage", "inventory.read", "inventory.manage", "inventory.writeoff", "inventory.all", "orders.manage", "imports.manage", "audit.read", "sales.use", "sales.read", "sales.cancel", "reports.read", "accounting.read", "pricing.manage", "customers.manage", "sales.approve", "sales.discount.manual", "sales.price.manual", "sales.wholesale.override"] },
  ADMIN: { name: "Administrador", permissions: ["admin.access", "settings.manage", "identity.manage", "catalog.read", "catalog.manage", "inventory.read", "inventory.manage", "inventory.writeoff", "inventory.all", "orders.manage", "imports.manage", "audit.read", "sales.use", "sales.read", "sales.cancel", "reports.read", "accounting.read", "pricing.manage", "customers.manage", "sales.approve", "sales.discount.manual", "sales.price.manual", "sales.wholesale.override"] },
  CATALOG_MANAGER: { name: "Gestor de catálogo", permissions: ["admin.access", "catalog.read", "catalog.manage", "orders.manage", "imports.manage"] },
  INVENTORY_MANAGER: { name: "Encargado de inventario", permissions: ["admin.access", "catalog.read", "inventory.read", "inventory.manage"] },
  SUPERVISOR: { name: "Supervisor", permissions: ["admin.access","catalog.read","inventory.read","sales.use","sales.read","sales.cancel","sales.approve","sales.discount.manual","sales.price.manual","sales.wholesale.override","customers.manage"] },
  CASHIER: { name: "Cajero", permissions: ["admin.access", "catalog.read", "inventory.read", "sales.use"] },
  ROUTE_SELLER: { name: "Vendedor de ruta", permissions: ["admin.access", "catalog.read", "inventory.read"] },
  CREDIT_MANAGER: { name: "Encargado de créditos", permissions: ["admin.access", "catalog.read"] },
} as const;
export type Principal = { id: string; active: boolean; permissions: string[]; locationIds: string[] };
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
export const CUSTOMER_ARCHIVE_PERMISSION = "customers.archive";
export const CUSTOMER_ARCHIVE_ROLES = ["SUPERADMIN", "ADMIN", "SUPERVISOR"];
