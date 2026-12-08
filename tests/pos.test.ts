import { describe,it,expect } from "vitest";
import { units,amount,averageCost,extendedCost,saleSchema,dateRange,saleRevenue } from "@/modules/pos/domain";
import { confirmSaleTransaction } from "@/modules/pos/operations";
import { vi } from "vitest";
import { randomUUID } from "node:crypto";
describe("Importes y reglas del POS",()=>{
 it("calcula centavos exactos y admite coma decimal",()=>{expect(units("0.10")+units("0,20")).toBe(30);expect(amount(30)).toBe("0.30");expect(amount(-31)).toBe("-0.31");});
 it("rechaza importes negativos, miles, NaN y límites excesivos",()=>{for(const s of ["-1","1,000.00","NaN","1e3","0.001","99999999999"])expect(()=>units(s)).toThrow();});
 it("costea por promedio ponderado con cuatro decimales",()=>{expect(averageCost(10,units("50",4),10,units("70",4))).toBe(units("60",4));expect(extendedCost(units("12.3456",4),3)).toBe(3704);});
 it("el costo de salidas parciales conserva el valor total inicial",()=>{const cost=units("0.3333",4);let total=0;for(let qty=3;qty>0;qty--)total+=extendedCost(cost,qty)-extendedCost(cost,qty-1);expect(total).toBe(100);});
 it("rechaza productos repetidos, cantidades fraccionadas y venta vacía",()=>{const base={key:randomUUID(),sessionId:randomUUID(),customerName:"",discount:"0",paymentMethod:"CASH",tendered:"10"};const id=randomUUID();for(const items of [[],[{productId:id,quantity:1.5}],[{productId:id,quantity:1},{productId:id,quantity:2}]])expect(saleSchema.safeParse({...base,items}).success).toBe(false);});
 it("separa mercancía y servicios en contabilidad y admite envío gratis con mercancía",()=>{
  expect(saleRevenue(42500,{shippingAmount:"75",repairAmount:"50"})).toEqual([
   {account:"4101",cents:30000},{account:"4102",cents:7500},{account:"4103",cents:5000},
  ]);
  expect(saleRevenue(30000,{shippingAmount:"0.00"})).toEqual([{account:"4101",cents:30000}]);
  expect(()=>saleRevenue(5000,{shippingAmount:"75"})).toThrow("superan");
 });
 it("cobra una factura de solo servicios y registra el ingreso sin crear movimientos de inventario",async()=>{
  const id=randomUUID(), actor={id:"cajero",active:true,permissions:["sales.use"],locationIds:["local"]};
  const data=saleSchema.parse({key:randomUUID(),sessionId:id,customerName:"",discount:"0",paymentMethod:"CASH",tendered:"150",items:[],shippingAmount:"25,50",repairAmount:"124.50"});
  const posSaleCreate=vi.fn().mockResolvedValue({id:randomUUID(),number:1});
  const inventoryCreate=vi.fn(),stockUpdate=vi.fn(),journalCreate=vi.fn();
  const tx={
   $queryRaw:vi.fn(), cashSession:{findUniqueOrThrow:async()=>({closedAt:null})},
   cashRegister:{findUniqueOrThrow:async()=>({active:true,locationId:"local",branchId:"sucursal"})},
   location:{findFirst:async()=>({branchId:"sucursal"})},moduleSetting:{findUnique:async()=>({enabled:true})},
   company:{findUniqueOrThrow:async()=>({minimumMarkupPercent:{toFixed:()=>"10.00"}})},
   product:{findMany:async()=>[]},posSale:{findUnique:async()=>null,create:posSaleCreate},
   inventoryDocument:{create:inventoryCreate},stockBalance:{update:stockUpdate},journalEntry:{create:journalCreate},auditEvent:{create:vi.fn()},
   priceApproval:{updateMany:vi.fn()},
  };
  await confirmSaleTransaction(tx as never,actor,data,{id,registerId:"caja"});
  expect(posSaleCreate).toHaveBeenCalledWith({data:expect.objectContaining({shippingAmount:"25.50",repairAmount:"124.50",total:"150.00",costTotal:"0.00",items:{create:[]}})});
  expect(journalCreate).toHaveBeenCalledWith({data:expect.objectContaining({lines:{create:[
   {account:"1101",debit:"150.00",credit:"0.00"},
   {account:"4102",debit:"0.00",credit:"25.50"},
   {account:"4103",debit:"0.00",credit:"124.50"},
  ]}})});
  expect(inventoryCreate).not.toHaveBeenCalled();
  expect(stockUpdate).not.toHaveBeenCalled();
 });
 it("incluye ambos días según la hora dominicana",()=>{const r=dateRange("2026-11-01","2026-11-20");expect(r.gte.toISOString()).toBe("2026-11-01T04:00:00.000Z");expect(r.lt.toISOString()).toBe("2026-11-21T04:00:00.000Z");});
 it("rechaza fechas inexistentes y rangos invertidos",()=>{expect(()=>dateRange("2026-02-30","2026-03-01")).toThrow();expect(()=>dateRange("2026-11-20","2026-11-01")).toThrow();});
});
