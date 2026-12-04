import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import ExcelJS from 'exceljs';
import {GUIDE_MARKER} from '../src/modules/imports/export-guide.ts';
import {parseImport} from '../src/modules/imports/parser.ts';
export async function run(origin,cookie,db){
 if(process.env.LOCAL_CHECK!=='1'||!process.env.LOCAL_DATA_DIR||resolve(process.env.LOCAL_DATA_DIR)===resolve('.local'))throw Error('Solo base aislada');
 for(const type of ['stock-template','template','inventory','catalog']){
  const response=await fetch(origin+'/api/admin/export?type='+type+'&format=xlsx',{headers:{cookie}});assert.equal(response.status,200,type);assert.ok(response.headers.get('content-type').includes('spreadsheetml'));assert.ok(response.headers.get('content-disposition').includes('.xlsx'));assert.equal(response.headers.get('cache-control'),'no-store');const bytes=Buffer.from(await response.arrayBuffer()),wb=new ExcelJS.Workbook();await wb.xlsx.load(bytes);assert.deepEqual(wb.worksheets.map(w=>w.name),['Datos','Leyenda']);const data=wb.getWorksheet('Datos'),guide=wb.getWorksheet('Leyenda');assert.equal(guide.getCell('A1').value,GUIDE_MARKER);assert.equal(guide.rowCount,data.columnCount+5);assert.equal(guide.getCell('A6').fill.fgColor.argb,'FFFFF2CC');assert.ok(data.getCell('A1').note);
  if(type.includes('template')){const parsed=await parseImport(bytes,'plantilla.xlsx');assert.equal(parsed.sheets.length,1);assert.equal(parsed.sheets[0].rows.length,0);assert.equal(parsed.sheets[0].headers.length,type==='stock-template'?22:14);}
  if(type==='inventory'){assert.equal(data.columnCount,4);assert.equal(data.getCell('D1').value,'Existencia');assert.ok(guide.getCell('B9').value.includes('Cantidad registrada'));}
  const legacy=await fetch(origin+'/api/admin/export?type='+type,{headers:{cookie}});assert.equal(legacy.status,200);assert.ok(legacy.headers.get('content-type').includes('text/csv'));assert.ok(!(await legacy.text()).includes(GUIDE_MARKER));
 }
 for(const path of ['/admin/inventario','/admin/importaciones','/admin/importaciones/inventario']){const page=await fetch(origin+path,{headers:{cookie}});assert.equal(page.status,200);const html=await page.text();assert.ok(html.includes('format=xlsx'));assert.ok(path==='/admin/inventario'?html.includes('Exportar existencias'):html.includes('leyenda')||html.includes('Leyenda'));}
 assert.equal((await fetch(origin+'/api/admin/export?type=inventory&format=xlsx')).status,401);assert.equal((await fetch(origin+'/api/admin/export?type=stock-template&format=xlsx')).status,401);assert.equal((await fetch(origin+'/api/admin/export?type=inventory&format=bad',{headers:{cookie}})).status,400);
 console.log('LEYENDAS VERIFICADAS: descargas reales de 4 Excel con hoja amarilla y notas en encabezados, existencia única, reglas obligatorias/opcionales, plantilla reimportable sin leyenda, datos separados, enlaces, CSV compatible y permisos. Solo base aislada.');
}
