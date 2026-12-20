import {randomUUID} from "node:crypto";
import {db} from "@/infrastructure/database";
import {amount} from "@/modules/pos/domain";
import {routeUnitPrice} from "@/modules/routes/sales";
import {RouteCheckout} from "../checkout";
import {loadRouteWorkspace,RouteWorkspace} from "../workspace";

export default async function RouteBilling({searchParams}:{searchParams:Promise<{route?:string;customer?:string}>}){
  const query=await searchParams;
  const workspace=await loadRouteWorkspace(query.route);
  const {selected,scope}=workspace;
  const [stock,client]=selected?await Promise.all([
    db.routeProduct.findMany({
      where:{routeId:selected.id,route:scope,quantity:{gt:0},product:{active:true,currency:"DOP"}},
      include:{product:{select:{sku:true,name:true,price:true}}},orderBy:[{product:{name:"asc"}},{productId:"asc"}],
    }),
    query.customer?db.salesRouteCustomer.findFirst({
      where:{routeId:selected.id,route:scope,customerId:query.customer,customer:{active:true}},
      select:{customer:{select:{id:true,name:true}}},
    }):null,
  ]):[[],null];
  return <RouteWorkspace active="facturar" workspace={workspace}>
    {selected&&<RouteCheckout key={`${selected.id}:${client?.customer.id??""}`} routeId={selected.id} requestKey={randomUUID()} customer={client?.customer}
      products={stock.map(row=>({id:row.productId,sku:row.product.sku,name:row.product.name,
        quantity:row.quantity,price:amount(routeUnitPrice(row.product.price,selected.markupPercent,row.routePrice)),
      }))}/>}
  </RouteWorkspace>;
}
