import {describe,it,expect} from "vitest";
import {stockPlan} from "@/modules/imports/stock-plan";
const current={quantity:20,reserved:0,cost:"10.0000"},incoming={quantity:7,cost:"20.0000"};
describe("Decisiones de importación sobre existencias",()=>{
 it("conserva cantidad y costo al elegir mantener",()=>expect(stockPlan(current,incoming,"KEEP")).toEqual({quantity:20,cost:"10.0000",delta:0,valueDelta:0}));
 it("suma unidades y pondera el costo sin perder la valoración",()=>expect(stockPlan(current,incoming,"ADD")).toEqual({quantity:27,cost:"12.5926",delta:7,valueDelta:14000}));
 it("reemplaza cantidad y costo con ajuste contable negativo",()=>expect(stockPlan(current,incoming,"REPLACE")).toEqual({quantity:7,cost:"20.0000",delta:-13,valueDelta:-6000}));
 it("permite reemplazar por cero",()=>expect(stockPlan(current,{quantity:0,cost:"20.0000"},"REPLACE")).toMatchObject({quantity:0,delta:-20,valueDelta:-20000}));
 it("protege las unidades reservadas",()=>expect(()=>stockPlan({...current,reserved:8},incoming,"REPLACE")).toThrow("reservadas"));
 it("sumar cero conserva costo y existencia",()=>expect(stockPlan(current,{quantity:0,cost:"20.0000"},"ADD")).toEqual({quantity:20,cost:"10.0000",delta:0,valueDelta:0}));
 it("rechaza saldos fuera del límite y existencias anteriores sin valorar",()=>{expect(()=>stockPlan(current,{quantity:1000000,cost:"1"},"ADD")).toThrow();expect(()=>stockPlan({...current,cost:null},incoming,"ADD")).toThrow("valoración");});
});
