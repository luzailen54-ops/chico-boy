import {GUIDE_SHEET,GUIDE_MARKER,PORTABLE_CATALOG_GUIDE} from "./export-guide";
import ExcelJS from "exceljs";
import { parse } from "csv-parse/sync";
import * as yauzl from "yauzl";
export const LIMITS = { bytes: 5 * 1024 * 1024, rows: 1000, columns: 40, cell: 10000, sheets: 10, expanded: 30 * 1024 * 1024 };
export type SheetData = { name: string; headers: string[]; rows: { number: number; cells: string[] }[] };
export type ImportSource = { fileName: string; sheets: SheetData[] };
function sheet(name: string, records: string[][], rowLimit:number): SheetData {
  if(records.length > rowLimit + 1) throw new Error(`Máximo ${rowLimit} filas por hoja.`);
  if(!records.length || !records[0].some(v => v.trim())) throw new Error("La primera fila debe contener encabezados.");
  const columns = Math.max(...records.map(r=>r.length)); if(columns > LIMITS.columns) throw new Error("Máximo 40 columnas.");
  if(records.some(r=>r.some(v=>v.length>LIMITS.cell))) throw new Error("Una celda supera 10000 caracteres.");
  const headers = Array.from({length: columns},(_,i)=>records[0][i]?.trim() || `Columna ${i+1}`);
  return { name, headers, rows: records.slice(1).map((cells,i)=>({number:i+2,cells:Array.from({length:columns},(_,j)=>cells[j] ?? "")})).filter(r=>r.cells.some(v=>v.trim())) };
}
async function checkZip(bytes: Buffer) {
  await new Promise<void>((resolve,reject)=>yauzl.fromBuffer(bytes,{lazyEntries:true},(error,zip)=>{
    if(error || !zip) { reject(new Error("El archivo Excel no es válido.")); return; }
    let total=0; let expanded=0; let entries=0; let workbook=false; let stopped=false;
    const fail=(message:string)=>{ if(stopped)return;stopped=true;zip.close();reject(new Error(message)); };
    zip.on("error",()=>fail("El archivo Excel está dañado."));
    zip.on("entry",entry=>{
      total+=entry.uncompressedSize; entries++;
      if(total>LIMITS.expanded || entries>2000 || (entry.generalPurposeBitFlag & 1)) { fail("Excel demasiado grande o cifrado. Simplifica el archivo."); return; }
      if(entry.fileName==="xl/workbook.xml") workbook=true;
      if(entry.fileName.toLowerCase().includes("vbaproject")) { fail("No se permiten macros."); return; }
      zip.openReadStream(entry,(error,stream)=>{
        if(error || !stream){fail("El archivo Excel está dañado.");return;}
        stream.on("data",chunk=>{expanded+=chunk.length;if(expanded>LIMITS.expanded){stream.destroy();fail("Excel demasiado grande al descomprimir. Simplifica el archivo.");}});
        stream.on("error",()=>fail("El archivo Excel está dañado."));
        stream.on("end",()=>{if(!stopped)zip.readEntry();});
      });
    });
    zip.on("end",()=>{ if(!stopped) workbook ? resolve() : reject(new Error("Usa un archivo .xlsx válido.")); });
    zip.readEntry();
  }));
}
export async function parseImport(bytes: Buffer, fileName: string, delimiter: "," | ";" | "\t" | "auto" = "auto", rowLimit=LIMITS.rows): Promise<ImportSource> {
  if(!bytes.length || bytes.length>LIMITS.bytes) throw new Error("El archivo debe pesar entre 1 byte y 5 MB.");
  const safeName = fileName.replace(/[\\/]/g,"_").slice(0,180);
  if(/\.csv$/i.test(fileName)) {
    let text: string; try { text=new TextDecoder("utf-8",{fatal:true}).decode(bytes); } catch { throw new Error("Guarda el CSV con codificación UTF-8."); }
    const directive=text.replace(/^\uFEFF/, "").match(/^sep=([,;\t])\r?\n/i);
    if(directive){text=text.replace(/^\uFEFF/, "").slice(directive[0].length);if(delimiter==="auto")delimiter=directive[1] as ","|";"|"\t";}
    if(delimiter==="auto"){
      const candidates=([",",";","\t"] as const).map(d=>{try{const rows:string[][]=parse(text,{bom:true,delimiter:d,relax_column_count:true,skip_empty_lines:true,to:20,max_record_size:400000});const width=rows[0]?.length??0;return {d,score:width>1?rows.filter(r=>r.length===width).length*100+Math.min(width,40):-1};}catch{return {d,score:-1};}}).sort((a,b)=>b.score-a.score);
      delimiter=candidates[0].d;
    }
    let records: string[][];
    try { records=parse(text,{bom:true,delimiter,relax_column_count:true,skip_empty_lines:false,max_record_size:400000,to:rowLimit+2}); } catch { throw new Error("CSV inválido. Revisa comillas y separador."); }
    if(records.length>rowLimit+1) throw new Error(`Máximo ${rowLimit} filas por hoja. Elimina filas vacías sobrantes o divide el archivo.`);
    while(records.length && records[records.length-1].every(v=>!v.trim())) records.pop();
    return {fileName:safeName,sheets:[sheet("CSV",records,rowLimit)]};
  }
  if(!/\.xlsx$/i.test(fileName)) throw new Error("Usa .xlsx o .csv. Convierte los archivos .xls antiguos a .xlsx.");
  await checkZip(bytes);
  const workbook=new ExcelJS.Workbook(); await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  if(workbook.worksheets.length>LIMITS.sheets) throw new Error("Máximo 10 hojas por archivo.");
  const sheets:SheetData[]=[];
  for(const ws of workbook.worksheets) {
    if(ws.name===GUIDE_SHEET&&[GUIDE_MARKER,PORTABLE_CATALOG_GUIDE].some(marker=>ws.getCell("A1").value===marker))continue;
    if(!ws.actualRowCount)continue;
    if(ws.rowCount>rowLimit+1 || ws.columnCount>LIMITS.columns) throw new Error(`Máximo ${rowLimit} filas y 40 columnas por hoja.`);
    const records:string[][]=[];
    for(let r=1;r<=ws.rowCount;r++) {
      const row:string[]=[];
      for(let c=1;c<=ws.columnCount;c++) {
        const cell=ws.getCell(r,c), value=cell.value;
        if(value===null || value===undefined) row.push("");
        else if(typeof value==="number") row.push(String(value));
        else if(typeof value==="string" || typeof value==="boolean") row.push(String(value));
        else if(typeof value==="object" && "richText" in value) row.push(value.richText.map(t=>t.text).join(""));
        else if("formula" in value || "sharedFormula" in value) {
          const result=cell.result;
          if(typeof result==="number" && Number.isFinite(result)) row.push(String(Number(result.toPrecision(15))));
          else if(typeof result==="string" || typeof result==="boolean") row.push(String(result));
          else throw new Error(`Hoja ${ws.name}, celda ${cell.address}: la fórmula no tiene un resultado válido guardado. Recalcúlala en Excel y guarda el archivo.`);
        }
        else if("hyperlink" in value) row.push(value.text || value.hyperlink);
        else throw new Error(`Hoja ${ws.name}, celda ${cell.address}: escribe un número o texto válido.`);
      }
      records.push(row);
    }
    sheets.push(sheet(ws.name,records,rowLimit));
  }
  if(!sheets.length) throw new Error("El Excel está vacío.");
  return {fileName:safeName,sheets};
}
