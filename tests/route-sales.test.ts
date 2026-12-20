import {expect,it,vi} from "vitest";
import type {PrismaClient} from "@/generated/client-commercial/client";
import {issueRouteSale,routeScope,routeUnitPrice} from "@/modules/routes/sales";
import {synchronizeCashCollection} from "@/modules/routes/collections";
import type {Principal} from "@/modules/identity/policy";

const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const seller:Principal={id:id(1),active:true,permissions:["admin.access","routes.use"],locationIds:[]};
const input={
  key:id(2),routeId:id(3),customerId:id(4),terms:"CREDIT",method:"CASH",deposit:"500.00",reference:"",
  dueDate:"2099-01-01",items:[{productId:id(5),quantity:3,price:"500.00"}],
};
function database(quantity=10){
  let invoice:unknown=null;
  let available=quantity;
  const tx={
    $queryRaw:vi.fn(),
    moduleSetting:{findUnique:vi.fn().mockResolvedValue({enabled:true})},
    salesRoute:{findFirst:vi.fn().mockResolvedValue({id:input.routeId,markupPercent:"25.00"})},
    customer:{findFirst:vi.fn().mockResolvedValue({id:input.customerId,name:"Cliente de prueba"})},
    routeProduct:{
      findMany:vi.fn(async()=>[{productId:id(5),quantity:available,routePrice:null,product:{sku:"TEST",name:"Producto",price:"400.00"}}]),
      updateMany:vi.fn(async({data}:{data:{quantity:{decrement:number}}})=>{available-=data.quantity.decrement;return {count:1};}),
    },
    routeSale:{
      findUnique:vi.fn(async()=>invoice),
      create:vi.fn(async({data}:{data:object})=>{invoice={id:id(6),number:1,...data};return invoice;}),
    },
    auditEvent:{create:vi.fn()},
    salesRouteCustomer:{upsert:vi.fn()},
  };
  const db={$transaction:async(fn:(client:typeof tx)=>Promise<unknown>)=>fn(tx)} as unknown as PrismaClient;
  return {db,tx,available:()=>available};
}

it("uses the route price and only exposes assigned routes to the seller",()=>{
  expect(routeScope(seller)).toEqual({active:true,users:{some:{userId:seller.id}}});
  expect(routeUnitPrice("400.00","25.00",null)).toBe(50000);
  expect(routeUnitPrice("400.00","25.00","520.00")).toBe(52000);
});

it("records a partial delivery and deposit once, even when the request is retried",async()=>{
  const {db,tx,available}=database();
  const invoice=await issueRouteSale(db,seller,input);
  expect(invoice).toMatchObject({total:"1500.00",paid:"500.00",paymentMethod:"CASH",customerName:"Cliente de prueba"});
  expect(available()).toBe(7);
  expect(await issueRouteSale(db,seller,input)).toEqual(invoice);
  expect(tx.routeSale.create).toHaveBeenCalledTimes(1);
  expect(tx.routeProduct.updateMany).toHaveBeenCalledExactlyOnceWith({
    where:{routeId:input.routeId,productId:id(5),quantity:{gte:3}},data:{quantity:{decrement:3}},
  });
});

it("leaves inventory and invoices untouched if the route, stock or price is unavailable",async()=>{
  const {db,tx}=database(2);
  await expect(issueRouteSale(db,seller,input)).rejects.toThrow("quedan 2 unidades");
  await expect(issueRouteSale(db,seller,{...input,items:[{productId:id(5),quantity:1,price:"400.00"}]})).rejects.toThrow("precio cambió");
  tx.salesRoute.findFirst.mockResolvedValueOnce(null);
  await expect(issueRouteSale(db,seller,input)).rejects.toThrow("no está disponible para tu usuario");
  expect(tx.routeSale.create).not.toHaveBeenCalled();
  expect(tx.routeProduct.updateMany).not.toHaveBeenCalled();
});

it("applies each offline receipt once and preserves a concurrent overpayment for review",async()=>{
  type Receipt={id:string;saleId:string;receivedById:string;amount:string;status:string;receivedAt:Date;reason:string|null};
  const receipts=new Map<string,Receipt>();
  const tx={
    moduleSetting:{findUnique:async()=>({enabled:true})},
    salesRoute:{findFirst:async()=>({id:id(3)})},
    $queryRaw:vi.fn(),
    routeSale:{findFirst:async()=>({id:id(6),total:"1500.00",paid:"500.00",dueDate:new Date("2099-01-01")})},
    routeCollection:{
      findUnique:async({where}:{where:{id:string}})=>receipts.get(where.id),
      aggregate:async()=>({_sum:{amount:[...receipts.values()].filter(receipt=>receipt.status==="APPLIED")
        .reduce((sum,receipt)=>sum+Number(receipt.amount),0).toFixed(2)}}),
      create:async({data}:{data:Receipt})=>receipts.set(data.id,data),
    },
    auditEvent:{create:vi.fn()},
  };
  const db={$transaction:async(fn:(client:typeof tx)=>Promise<unknown>)=>fn(tx)} as unknown as PrismaClient;
  const cash={id:id(10),saleId:id(6),routeId:id(3),operatorId:seller.id,cents:30000,receivedAt:"2026-12-18T12:30:00.000Z"};
  expect(await synchronizeCashCollection(db,seller,cash)).toMatchObject({status:"APPLIED",balance:70000});
  expect(await synchronizeCashCollection(db,seller,cash)).toMatchObject({status:"APPLIED",balance:70000});
  expect(receipts.size).toBe(1);
  expect(await synchronizeCashCollection(db,seller,{...cash,id:id(11),cents:80000})).toMatchObject({status:"REVIEW",balance:70000});
  expect(receipts.size).toBe(2);
  expect(receipts.get(id(11))?.amount).toBe("800.00");
  await expect(synchronizeCashCollection(db,{...seller,id:id(99)},cash)).rejects.toThrow("Inicia sesión con el usuario");
});
