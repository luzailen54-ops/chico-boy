import {describe,it,expect} from "vitest";
import {reviewIssues,type ReviewRow} from "@/modules/imports/review";
const row:ReviewRow={id:"1",rowNumber:2,sku:"ABC",action:"OPENING",applied:false,errors:[],payload:{name:"Máquina",quantity:7,originalQuantity:"7",cost:"10.0000",value:"70.00",currentPrice:"20.00"}};
describe("Revisión previa del inventario",()=>{
 it("no alerta sobre un producto sin inconsistencias",()=>expect(reviewIssues(row)).toEqual([]));
 it("mantiene visibles los negativos convertidos a cero",()=>{const issues=reviewIssues({...row,payload:{...row.payload,originalQuantity:"-3.0",quantity:0}});expect(issues).toContainEqual(expect.objectContaining({level:"warning",field:"quantity",message:expect.stringContaining("-3.0")}));});
 it("distingue formatos reconocidos de advertencias",()=>{const issues=reviewIssues({...row,payload:{...row.payload,originalQuantity:"7.0"}});expect(issues).toHaveLength(1);expect(issues[0]).toMatchObject({level:"info",field:"quantity"});});
 it("advierte por costos y precios cero",()=>{const issues=reviewIssues({...row,payload:{...row.payload,cost:"0",newPrice:"0"}});expect(issues.filter(i=>i.level==="warning").map(i=>i.field)).toEqual(expect.arrayContaining(["cost","price"]));});
 it("revisa el precio efectivo incluyendo promociones",()=>{const issues=reviewIssues({...row,payload:{...row.payload,promotionalPrice:"8"}});expect(issues).toContainEqual(expect.objectContaining({level:"warning",field:"price",message:expect.stringContaining("menor que el costo")}));});
 it("señala variaciones de precio grandes sin bloquearlas",()=>{expect(reviewIssues({...row,payload:{...row.payload,newPrice:"40"}})).toContainEqual(expect.objectContaining({level:"warning",message:expect.stringContaining("50 %")}));});
 it("ubica el error de historial en cantidades y propone un destino nuevo",()=>{const issues=reviewIssues({...row,action:"ERROR",errors:["Ya existe inventario, costo o historial en este destino."]});expect(issues[0]).toMatchObject({level:"error",field:"quantity",suggestion:expect.stringContaining("almacén sin historial")});expect(issues).toHaveLength(1);});
 it("conserva varios errores de la misma fila y sus sugerencias",()=>{const issues=reviewIssues({...row,action:"ERROR",errors:["Cantidad ambigua","Precio de venta: formato inválido"]});expect(issues.map(i=>i.field)).toEqual(["quantity","price"]);expect(issues.every(i=>i.suggestion.length>0)).toBe(true);});
});

it('producto existente es una advertencia, no un error',()=>{const issues=reviewIssues({...row,payload:{...row.payload,existing:true,stockMode:'ADD'}});expect(issues).toContainEqual(expect.objectContaining({level:'warning',message:expect.stringContaining('Producto existe')}));expect(issues.some(i=>i.level==='error')).toBe(false);});
it('código no encontrado permite crear u omitir sin error',()=>{for(const action of ['CREATE','SKIP']){const issues=reviewIssues({...row,action});expect(issues).toContainEqual(expect.objectContaining({level:'warning',message:expect.stringContaining('no existe')}));expect(issues.some(i=>i.level==='error')).toBe(false);}});
