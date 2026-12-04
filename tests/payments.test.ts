import {describe,it,expect} from "vitest";
import {paymentPlan} from "@/modules/pos/payments";
describe("Cobros mixtos",()=>{
 it("distribuye efectivo y transferencias de dos bancos",()=>{const p=paymentPlan(20000,[{method:"CASH",amount:"50"},{method:"TRANSFER",amount:"100",bankId:"A"},{method:"TRANSFER",amount:"50",bankId:"B"}]);expect(p).toMatchObject({paymentMethod:"MIXED",tendered:20000,change:0});expect(p.rows.map(p=>p.amount)).toEqual(["50.00","100.00","50.00"]);});
 it("el cambio procede solo del efectivo",()=>{const p=paymentPlan(18000,[{method:"CASH",amount:"100"},{method:"TRANSFER",amount:"100",bankId:"A"}]);expect(p.change).toBe(2000);expect(p.rows[0]).toMatchObject({amount:"80.00",tendered:"100.00"});});
 it("no convierte un exceso de transferencia en cambio",()=>expect(()=>paymentPlan(10000,[{method:"TRANSFER",amount:"101",bankId:"A"}])).toThrow("superan"));
 it("exige banco y pago suficiente",()=>{expect(()=>paymentPlan(10000,[{method:"TRANSFER",amount:"100"}])).toThrow("banco");expect(()=>paymentPlan(10000,[{method:"CASH",amount:"99"}])).toThrow("insuficiente");});
 it("impide dos líneas de efectivo y pagos cero",()=>{expect(()=>paymentPlan(10000,[{method:"CASH",amount:"50"},{method:"CASH",amount:"50"}])).toThrow("sola línea");expect(()=>paymentPlan(10000,[{method:"CARD",amount:"0"}])).toThrow("mayor que cero");});
 it("admite solo transferencias repartidas sin efectivo",()=>expect(paymentPlan(10000,[{method:"TRANSFER",amount:"30",bankId:"A"},{method:"TRANSFER",amount:"70",bankId:"B"}])).toMatchObject({paymentMethod:"MIXED",change:0}));
});
