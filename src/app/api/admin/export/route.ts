import {exportWorkbook} from "@/modules/imports/export-workbook";
import {STOCK_CATALOG_LABELS} from "@/modules/imports/stock-catalog";
import { requirePermission } from "@/modules/identity/access";
import { db } from "@/infrastructure/database";
import { AccessError } from "@/shared/errors";
function csvCell(value:unknown) { let text=String(value??""); if(/^[\s]*[=+\-@]/.test(text))text=`'${text}`;return `"${text.replace(/"/g,'""')}"`; }
export async function GET(request:Request) {
  try {
    const params=new URL(request.url).searchParams,type=params.get("type"),format=params.get("format")??"csv";if(!["csv","xlsx"].includes(format))return Response.json({error:"Formato no válido."},{status:400});let rows:unknown[][];let name:string;
    const exporter=await requirePermission("admin.access");
    if(exporter.blockedModules?.includes("imports"))throw new AccessError(403,"Tu usuario no tiene acceso a importar o exportar.");
    if(type==="stock-template" || type==="stock-template-full") {
      await requirePermission("inventory.manage","inventory");
      await requirePermission("inventory.manage","imports");
      const basic=["Código del producto","Descripción del producto","Cantidad","Costo unitario","Precio de venta"];
      rows=[type==="stock-template" ? basic : [...basic,"Precio general 2","Mínimo sobre costo %","Precio al por mayor","Descuento máximo general %","Descuento máximo mayorista %","Permitir precio manual","Descuento máximo general RD$ / unidad","Descuento máximo mayorista RD$ / unidad",...Object.values(STOCK_CATALOG_LABELS)]];
      name=type==="stock-template" ? "plantilla-inventario-inicial" : "plantilla-inventario-completa";
    } else if(type==="inventory") {
      const actor=await requirePermission("inventory.read","inventory");const where=actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}};
      const balances=await db.stockBalance.findMany({where,include:{product:true,location:true},take:10001});if(balances.length>10000)return Response.json({error:"La exportación supera 10000 filas."},{status:413});
      rows=[["Código del producto","Producto","Ubicación","Existencia"],...balances.map(b=>[b.product.sku,b.product.name,b.location.name,b.onHand])];name="inventario";
    } else {
      await requirePermission("catalog.read","catalog");const headers=["Código del producto","Nombre","Marca","Categoría","Precio regular","Precio promocional","URL","Descripción corta","Descripción","Activo","Visible","Destacado","Precio general 2","Mínimo sobre costo %"];
      if(type==="template"){rows=[headers];name="plantilla-productos";}
      else if(type==="catalog") {
        const products=await db.product.findMany({include:{brand:true,category:true},orderBy:{sku:"asc"},take:10001});
        if(products.length>10000)return Response.json({error:"La exportación supera 10000 filas."},{status:413});
        rows=[
          [...headers,"Nombre de la marca","Nombre de la categoría","Versión de catálogo"],
          ...products.map(p=>[
            p.sku,p.name,p.brand.slug,p.category.slug,p.price.toFixed(2),p.promotionalPrice?.toFixed(2)??"",p.slug,
            p.shortDescription,p.description,p.active,p.visible,p.featured,p.retailPrice2?.toFixed(2)??"",
            p.minMarkupPercent?.toFixed(2)??"",p.brand.name,p.category.name,1,
          ]),
        ];
        name="catalogo";
      }
      else return Response.json({error:"Tipo no válido."},{status:400});
    }
    if(format==="xlsx"){const bytes=await exportWorkbook(rows,type??"");return new Response(new Uint8Array(bytes as ArrayBuffer),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":`attachment; filename="chico-boy-${name}.xlsx"`,"Cache-Control":"no-store"}});}
    return new Response("\uFEFF"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":`attachment; filename="chico-boy-${name}.csv"`,"Cache-Control":"no-store"}});
  }catch(error){return Response.json({error:error instanceof AccessError?error.message:"No se pudo exportar."},{status:error instanceof AccessError?error.status:503});}
}
