import { loadReport,csv,type ReportQuery } from "@/modules/pos/reports";
import { AccessError } from "@/shared/errors";
import { PosError } from "@/modules/pos/domain";
export async function GET(request:Request){
 try{const data=await loadReport(Object.fromEntries(new URL(request.url).searchParams) as ReportQuery);if(data.truncated)return new Response("Reduce los filtros: el resultado supera 5.000 filas.",{status:413});return new Response(csv(data.headers,data.rows),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":`attachment; filename="${data.type}-${data.range.from}-${data.range.to}.csv"`,"Cache-Control":"private, no-store"}});}catch(e){return new Response(e instanceof AccessError||e instanceof PosError?e.message:"No se pudo generar el reporte.",{status:e instanceof AccessError?e.status:e instanceof PosError?400:500,headers:{"Cache-Control":"no-store"}});}
}
