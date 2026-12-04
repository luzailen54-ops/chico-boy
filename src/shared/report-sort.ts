export type SortKind="text"|"number"|"date";
const collator=new Intl.Collator("es-DO",{numeric:true,sensitivity:"base"});
export function reportColumnKind(header:string):SortKind{
 if(/^(Fecha|Abierta RD|Cerrada RD|Última venta)/i.test(header))return "date";
 if(/DOP|^Unidades |^Facturas con venta$|^Existencia actual$|^(Número interno|Venta|Factura original|Nueva factura|Anulación|Entrada|Cantidad|Existencia)$/i.test(header))return "number";
 return "text";
}
function dateValue(value:string){const m=value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);return m?Date.UTC(+m[3],+m[2]-1,+m[1],+(m[4]??0),+(m[5]??0),+(m[6]??0)):NaN;}
export function sortReportRows(rows:string[][],column:number,direction:"asc"|"desc",kind:SortKind){
 return rows.map((row,index)=>({row,index})).sort((a,b)=>{const av=a.row[column]??"",bv=b.row[column]??"";if(!av.trim()||!bv.trim())return (!av.trim()?1:0)-(!bv.trim()?1:0)||a.index-b.index;
 const an=kind==="date"?dateValue(av):Number(av),bn=kind==="date"?dateValue(bv):Number(bv),comparison=kind!=="text"&&Number.isFinite(an)&&Number.isFinite(bn)?an-bn:collator.compare(av,bv);return (direction==="asc"?comparison:-comparison)||a.index-b.index;}).map(v=>v.row);
}
