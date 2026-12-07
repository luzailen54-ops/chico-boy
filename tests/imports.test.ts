import { describe,expect,it } from "vitest";
import ExcelJS from "exceljs";
import { parseImport } from "@/modules/imports/parser";
import { booleanValue,money,mappedValues,FIELDS } from "@/modules/imports/mapping";
describe("Lectura segura de productos",()=>{
  it("conserva SKU con ceros y celdas entrecomilladas",async()=>{const source=await parseImport(Buffer.from('\uFEFFCódigo,Nombre,Precio\r\n0001,"Máquina, profesional",1250.50\r\n'),"productos.csv");expect(source.sheets[0].rows[0].cells).toEqual(["0001","Máquina, profesional","1250.50"]);});
  it("admite punto y coma y texto multilínea",async()=>{const source=await parseImport(Buffer.from('sku;nombre\r\n01;"Primera\nsegunda"'),"productos.csv",";");expect(source.sheets[0].rows[0].cells[1]).toBe("Primera\nsegunda");});
  it("lee hojas Excel conservando códigos como texto",async()=>{const book=new ExcelJS.Workbook();book.addWorksheet("Productos").addRows([["SKU","Nombre","Precio"],["0002","Máquina",1200.5]]);const bytes=Buffer.from(await book.xlsx.writeBuffer());const source=await parseImport(bytes,"productos.xlsx");expect(source.sheets[0].rows[0].cells).toEqual(["0002","Máquina","1200.5"]);});
  it("lee resultados de fórmulas normales y compartidas sin ejecutarlas",async()=>{
    const book=new ExcelJS.Workbook(), sheet=book.addWorksheet("Datos");
    sheet.addRows([["SKU","Precio"],["A",{formula:"1-1",result:0}],["B",{formula:"0.1+0.2",result:0.30000000000000004,shareType:"shared",ref:"B3:B4"}],["C",{sharedFormula:"B3",result:0.3}]]);
    const parsed=await parseImport(Buffer.from(await book.xlsx.writeBuffer()),"productos.xlsx");
    expect(parsed.sheets[0].rows.map(row=>row.cells[1])).toEqual(["0","0.3","0.3"]);
  });
  it("indica la celda de una fórmula sin resultado guardado",async()=>{
    const book=new ExcelJS.Workbook();
    book.addWorksheet("Datos").addRows([["SKU","Precio"],["A",{formula:"1+1"}]]);
    await expect(parseImport(Buffer.from(await book.xlsx.writeBuffer()),"productos.xlsx")).rejects.toThrow("Datos, celda B2");
  });
  it("rechaza demasiadas filas y archivos antiguos",async()=>{await expect(parseImport(Buffer.from("sku\n"+Array.from({length:1001},(_,i)=>String(i)).join("\n")),"grande.csv")).rejects.toThrow("1000 filas");await expect(parseImport(Buffer.from("foo"),"antiguo.xls")).rejects.toThrow(".xlsx");});
  it("rechaza CSV no UTF-8 y cabeceras vacías",async()=>{await expect(parseImport(Buffer.from([0xff,0xff]),"productos.csv")).rejects.toThrow("UTF-8");await expect(parseImport(Buffer.from(",\nuno,dos"),"productos.csv")).rejects.toThrow("encabezados");});
  it("no confunde decimales con separadores de miles",()=>{expect(money("1250,50")).toBe("1250.50");expect(()=>money("1,250.50")).toThrow("Precio inválido");expect(()=>money("-10")).toThrow();});
  it("distingue columnas omitidas y celdas vacías",()=>{const columns=Object.fromEntries(FIELDS.map(f=>[f,null]));columns.sku=0 as never;columns.promotionalPrice=1 as never;const mapped=mappedValues([" SKU1 ",""],{sheet:0,columns} as Parameters<typeof mappedValues>[1]);expect(mapped).toEqual({sku:"SKU1",promotionalPrice:""});expect(mapped.description).toBeUndefined();});
  it("rechaza estados desconocidos",()=>{expect(booleanValue("Sí")).toBe(true);expect(booleanValue("false")).toBe(false);expect(()=>booleanValue("tal vez")).toThrow();});
});

describe("Detección automática CSV",()=>{
 it("detecta punto y coma con comas decimales y comas en descripción",async()=>{const r=await parseImport(Buffer.from('Código;Descripción;Cantidad\n001;"Máquina, profesional";7,0'),'a.csv');expect(r.sheets[0].rows[0].cells).toEqual(['001','Máquina, profesional','7,0']);});
 it("detecta tabulaciones y directiva de Excel",async()=>{const r=await parseImport(Buffer.from('sep=;\r\nCódigo;Cantidad\r\n001;7.0'),'a.csv');expect(r.sheets[0].headers).toEqual(['Código','Cantidad']);const t=await parseImport(Buffer.from('Código\tCantidad\n001\t7'),'a.csv');expect(t.sheets[0].rows[0].cells).toEqual(['001','7']);});
});
