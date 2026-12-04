import ExcelJS from "exceljs";
import {FIELD_GUIDE,GUIDE_MARKER,GUIDE_SHEET} from "./export-guide";

// Runtime download generator. Data remains a plain first sheet for re-import.
export async function exportWorkbook(rows:unknown[][],type:string){
 const workbook=new ExcelJS.Workbook();workbook.creator="Chico Boy";workbook.created=new Date();
 const data=workbook.addWorksheet("Datos",{views:[{state:"frozen",ySplit:1}],properties:{tabColor:{argb:"FF0F766E"}}});
 for(const row of rows)data.addRow(row.map(value=>value==null?null:typeof value==="number"||typeof value==="boolean"?value:String(value)));
 const headers=rows[0]?.map(String)??[];
 headers.forEach((header,i)=>{const column=data.getColumn(i+1);column.width=Math.min(48,Math.max(20,header.length+3));const cell=data.getCell(1,i+1),guide=FIELD_GUIDE[header];cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFE699"}};cell.font={bold:true,color:{argb:"FF563B00"}};cell.alignment={vertical:"middle",wrapText:true};if(guide)cell.note=`${guide.meaning}\n${guide.requirement}\nConsulta también la hoja Leyenda.`;if(["Código del producto","URL","URL corta"].includes(header))column.numFmt="@";});
 data.getRow(1).height=48;
 if(rows.length>1)data.autoFilter={from:{row:1,column:1},to:{row:rows.length,column:headers.length}};
 data.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:"1:1"};
 const guide=workbook.addWorksheet(GUIDE_SHEET,{properties:{tabColor:{argb:"FFFFC000"}},views:[{state:"frozen",ySplit:5}]});
 guide.columns=[{width:37},{width:95},{width:49}];
 guide.mergeCells("A1:C1");guide.getCell("A1").value=GUIDE_MARKER;
 guide.mergeCells("A2:C2");guide.getCell("A2").value=type==="inventory"?"Consulta la existencia registrada por producto y almacén en la hoja Datos. La hoja Leyenda explica cada campo.":"Completa únicamente la hoja Datos y conserva los encabezados. Esta hoja Leyenda es informativa y el importador de Chico Boy la omite automáticamente.";
 guide.mergeCells("A3:C3");guide.getCell("A3").value=type==="inventory"?"Ejemplo: una existencia de 10, menos una venta de 2 y una baja de 1, deja 7 unidades. Las entradas suman y las salidas restan.":type==="stock-template"?"En inventario: código obligatorio; descripción solo para crear; cantidad vacía conserva, cero explícito sí se procesa. Los demás campos dependen de la operación.":"Esta plantilla corresponde al catálogo de productos. Las reglas de celdas vacías pueden diferir de la carga de inventario; revisa la explicación de cada campo.";
 guide.mergeCells("A4:C4");guide.getCell("A4").value=`Exportado: ${new Date().toLocaleString("es-DO",{timeZone:"America/Santo_Domingo",hour12:false})} · República Dominicana · Los saldos exportados son una fotografía del sistema en ese momento.`;
 guide.addRow(["Campo","Significado y uso","¿Es obligatorio?"]);
 for(const header of headers){const field=FIELD_GUIDE[header];if(!field)throw new Error(`Falta la leyenda de ${header}`);guide.addRow([header,field.meaning,field.requirement]);}
 guide.eachRow(row=>{row.height=row.number<=4?(row.number===1?30:46):row.number===5?30:76;row.eachCell(cell=>{cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:row.number===1||row.number===5?"FFFFC000":"FFFFF2CC"}};cell.font={name:"Calibri",size:11,bold:row.number===1||row.number===5,color:{argb:"FF3D3200"}};cell.alignment={wrapText:true,vertical:"middle"};cell.border={bottom:{style:"thin",color:{argb:"FFE6D391"}}};});});
 guide.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:"1:5"};
 return workbook.xlsx.writeBuffer();
}
