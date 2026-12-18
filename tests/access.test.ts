import { describe, expect, it } from "vitest";
import { assertAccess, invoicePermissions, isRouteOnly, ROLE_DEFINITIONS, ROUTES_MANAGE, ROUTES_USE, type Principal } from "@/modules/identity/policy";
import {applyModuleAccess,COST_READ} from "@/modules/identity/module-access";
const seller: Principal = { id: "seller", active: true, permissions: [...ROLE_DEFINITIONS.ROUTE_SELLER.permissions], locationIds: [] };
const sellerWithInventory:Principal={...seller,permissions:[...seller.permissions,"inventory.read"],locationIds:["warehouse-1"]};
describe("Autorización comercial", () => {
  it("rechaza solicitudes sin sesión", () => { expect(() => assertAccess(null, "admin.access")).toThrow("Debes iniciar sesión"); });
  it("rechaza cuentas desactivadas aunque conserven permisos", () => { expect(() => assertAccess({ ...seller, active: false }, "admin.access")).toThrow("No tienes permiso"); });
  it("aplica el alcance por almacén cuando se concede inventario adicional", () => {
    expect(() => assertAccess(sellerWithInventory, "inventory.read", { locationId: "warehouse-2" })).toThrow("Ubicación no autorizada");
    expect(assertAccess(sellerWithInventory, "inventory.read", { locationId: "warehouse-1" })).toBe(sellerWithInventory);
  });
  it("abre únicamente rutas por defecto y admite permisos adicionales", () => {
    expect(isRouteOnly(seller.permissions)).toBe(true);
    expect(isRouteOnly(sellerWithInventory.permissions)).toBe(false);
    expect(assertAccess(seller, ROUTES_USE, {moduleEnabled:true})).toBe(seller);
    expect(() => assertAccess(seller, ROUTES_USE, {moduleEnabled:false})).toThrow("No tienes permiso");
    expect(() => assertAccess(seller, "inventory.read")).toThrow("No tienes permiso");
    expect(() => assertAccess(seller, ROUTES_MANAGE)).toThrow("No tienes permiso");
  });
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

it("bloquea la mercancía del cajero sin retirar el acceso a ventas o rutas",()=>{
  const permissions=applyModuleAccess([...ROLE_DEFINITIONS.CASHIER.permissions,ROUTES_USE],["CASHIER"],["catalog","inventory"],null);
  expect(permissions).toContain("sales.use");
  expect(permissions).toContain(ROUTES_USE);
  expect(permissions).not.toContain("inventory.read");
  expect(permissions).not.toContain("catalog.read");
  expect(permissions).not.toContain(COST_READ);
});

it("conserva existencias y fichas cuando el bloqueo se limita a costos",()=>{
  const permissions=applyModuleAccess([...ROLE_DEFINITIONS.ADMIN.permissions],["ADMIN"],[],"DENY");
  expect(permissions).toContain("inventory.read");
  expect(permissions).toContain("catalog.manage");
  expect(permissions).not.toContain("inventory.manage");
  expect(permissions).not.toContain("reports.read");
  expect(permissions).not.toContain(COST_READ);
});
