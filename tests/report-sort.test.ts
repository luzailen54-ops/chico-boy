import {describe,it,expect} from "vitest";
import {sortReportRows,reportColumnKind} from "@/shared/report-sort";
describe("Orden de los reportes",()=>{
 it("ordena importes negativos y decimales por valor, sin mutar la fuente",()=>{const rows=[["10.00"],["2.50"],["-3799.66"],["100.00"]];expect(sortReportRows(rows,0,"asc","number").map(r=>r[0])).toEqual(["-3799.66","2.50","10.00","100.00"]);expect(rows[0][0]).toBe("10.00");expect(sortReportRows(rows,0,"desc","number")[0][0]).toBe("100.00");});
 it("ordena fechas RD por año, mes, día y hora, incluyendo cambio de año",()=>{const rows=[["01/01/2027, 01:00:00"],["24/11/2026, 15:37:59"],["02/12/2026, 00:00:00"],["24/11/2026, 09:00:00"]];expect(sortReportRows(rows,0,"asc","date").map(r=>r[0])).toEqual([rows[3][0],rows[1][0],rows[2][0],rows[0][0]]);});
 it("conserva códigos como texto natural, empates estables y vacíos al final",()=>{expect(sortReportRows([[""],["Caja 10"],["Caja 2"],["caja 2"]],0,"asc","text").map(r=>r[0])).toEqual(["Caja 2","caja 2","Caja 10",""]);expect(sortReportRows([[""],["10"],["2"]],0,"desc","number").map(r=>r[0])).toEqual(["10","2",""]);expect(reportColumnKind("Código del producto")).toBe("text");});
 it("identifica las columnas de los distintos reportes",()=>{for(const h of ["Total DOP","Margen bruto DOP","Número interno","Cantidad","Existencia","Nueva factura"])expect(reportColumnKind(h)).toBe("number");for(const h of ["Fecha RD","Abierta RD","Cerrada RD"])expect(reportColumnKind(h)).toBe("date");expect(reportColumnKind("Cliente")).toBe("text");});
 it("ordena el conjunto completo antes de paginar",()=>{const rows=Array.from({length:45},(_,n)=>[String(45-n)]);expect(sortReportRows(rows,0,"asc","number").slice(0,20).map(r=>Number(r[0]))).toEqual(Array.from({length:20},(_,n)=>n+1));});
});
