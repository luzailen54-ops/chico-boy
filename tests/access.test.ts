import { describe, expect, it } from "vitest";
import { assertAccess, invoicePermissions, ROLE_DEFINITIONS, type Principal } from "@/modules/identity/policy";
const seller: Principal = { id: "seller", active: true, permissions: [...ROLE_DEFINITIONS.ROUTE_SELLER.permissions], locationIds: ["vehicle-1"] };
describe("Autorización comercial", () => {
  it("rechaza solicitudes sin sesión", () => { expect(() => assertAccess(null, "admin.access")).toThrow("Debes iniciar sesión"); });
  it("rechaza cuentas desactivadas aunque conserven permisos", () => { expect(() => assertAccess({ ...seller, active: false }, "admin.access")).toThrow("No tienes permiso"); });
  it("impide al vendedor acceder a otro vehículo", () => { expect(() => assertAccess(seller, "inventory.read", { locationId: "vehicle-2" })).toThrow("Ubicación no autorizada"); });
  it("permite consultar el vehículo asignado", () => { expect(assertAccess(seller, "inventory.read", { locationId: "vehicle-1" })).toBe(seller); });
  it("no permite modificar inventario con permiso de lectura", () => { expect(() => assertAccess(seller, "inventory.manage")).toThrow("No tienes permiso"); });
  it("bloquea módulos deshabilitados incluso para administradores", () => { const admin = { ...seller, permissions: [...ROLE_DEFINITIONS.ADMIN.permissions] }; expect(() => assertAccess(admin, "inventory.manage", { moduleEnabled: false })).toThrow("No tienes permiso"); });
  it("permite al administrador autorizado acceder a todas las ubicaciones", () => { const admin = { ...seller, permissions: [...ROLE_DEFINITIONS.ADMIN.permissions] }; expect(assertAccess(admin, "inventory.read", { locationId: "warehouse" })).toBe(admin); });
  it("no concede operaciones futuras antes de implementarlas", () => { expect(() => assertAccess(seller, "sales.confirm")).toThrow("No tienes permiso"); });
});

it('reserva anulaciones y correcciones a administradores y supervisores, sin aceptar concesiones de otros roles',()=>{
 for(const role of ['SUPERADMIN','ADMIN','SUPERVISOR'] as const)expect([...ROLE_DEFINITIONS[role].permissions]).toContain('sales.cancel');
 expect(invoicePermissions(['CASHIER','USER-123'],['sales.use','sales.cancel'])).toEqual(['sales.use']);
 expect(invoicePermissions(['SUPERVISOR'],['sales.use','sales.cancel'])).toContain('sales.cancel');
});
