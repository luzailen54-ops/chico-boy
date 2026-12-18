export const USER_MODULES={
  catalog:"Productos y catálogo",
  inventory:"Inventario, entradas y bajas",
  sales:"Punto de venta, facturas y clientes",
  orders:"Pedidos del catálogo",
  imports:"Importar y exportar",
  routes:"Ventas en ruta",
  reports:"Reportes",
  accounting:"Contabilidad y Tesorería",
  identity:"Usuarios y perfiles",
  settings:"Configuración, empresa y respaldos",
} as const;

export const COST_READ="costs.read";
const COST_ROLES=["SUPERADMIN","ADMIN","INVENTORY_MANAGER","CATALOG_MANAGER"];
const COST_OPERATIONS=new Set(["inventory.manage","pricing.manage","reports.read","accounting.read"]);
const PERMISSION_MODULES:Record<string,string>={
  "pricing.manage":"inventory",
  "customers.manage":"sales",
  "customers.delete":"sales",
  "cash.prepare":"sales",
};

export function applyModuleAccess(permissions:string[],roles:string[],blockedModules:string[],costAccess:string|null){
  const canReadCosts=costAccess==="ALLOW"||(costAccess!=="DENY"&&roles.some(role=>COST_ROLES.includes(role)));
  return [...permissions,...(canReadCosts?[COST_READ]:[])].filter(permission=>{
    if(permission==="inventory.all")return true;
    if(!canReadCosts&&(permission===COST_READ||COST_OPERATIONS.has(permission)))return false;
    const module=PERMISSION_MODULES[permission]??permission.split(".")[0];
    return !blockedModules.includes(module);
  });
}
