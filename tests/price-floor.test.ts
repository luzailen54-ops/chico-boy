import {it,expect} from 'vitest';
import {minimumSalePrice,assertMinimumSale,markupSchema,reviewedMinimum} from '@/modules/pos/price-floor';
import {adjustDraftPrices,validateApproval} from '@/modules/pos/approvals';
import {saleSchema} from '@/modules/pos/domain';
import {discountSalesWhere} from '@/modules/pos/daily-discounts';
import {priceLine} from '@/modules/pos/pricing';
it('calcula sobre costo y permite solo elevar el mínimo por producto',()=>{expect(minimumSalePrice('100','10')).toMatchObject({price:'110.00',markup:'10.00'});expect(minimumSalePrice('100','10','20')).toMatchObject({price:'120.00',markup:'20.00'});expect(minimumSalePrice('100','10','5').price).toBe('110.00');});
it('redondea al centavo superior sin permitir precios menores por fracciones de costo',()=>{expect(minimumSalePrice('100.0001','10').price).toBe('110.01');expect(minimumSalePrice('0.0001','10').price).toBe('0.01');expect(minimumSalePrice('0','10').price).toBe('0.00');});
it('comprueba el total final por unidad después de descuentos',()=>{expect(()=>assertMinimumSale(21999,2,'100','10')).toThrow('mínimo');expect(assertMinimumSale(22000,2,'100','10').price).toBe('110.00');});
it('acepta una excepción entre el costo y el mínimo solo con autorización para el costo vigente',()=>{
 const review=(total:number,cost:string,approvedCost?:string)=>reviewedMinimum(total,1,cost,'10',null,'Producto',approvedCost);
 expect(()=>review(10500,'100')).toThrow('autorización');
 expect(review(10500,'100','100.0000').price).toBe('110.00');
 expect(()=>review(10500,'102','100.0000')).toThrow('costo cambió');
 expect(()=>review(9999,'100','100.0000')).toThrow('debajo del costo');
});
it('el filtro de descuentos del día conserva la ubicación y excluye facturas anuladas',()=>{
 const actor={id:'cajero',active:true,permissions:['sales.use'],locationIds:['almacen']};
 const owned={session:{register:{locationId:{in:['almacen']}}},createdById:'cajero'};
 expect(discountSalesWhere(actor,'2026-12-08')).toEqual({
  createdAt:{gte:new Date('2026-12-08T04:00:00Z'),lt:new Date('2026-12-09T04:00:00Z')},
  cancellation:null,OR:[{...owned,correctionOfId:null},{correctionRoot:{original:owned}}],
 });
 const supervisor=discountSalesWhere({...actor,permissions:['sales.use','sales.read']},'2026-12-08');
 expect(supervisor).not.toHaveProperty('createdById');
 expect(supervisor).toHaveProperty('session.register.locationId.in',['almacen']);
});
it('un ajuste reemplaza el descuento de esa línea y conserva los demás productos',()=>{
 const id='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000004';
 const draft=saleSchema.parse({key:'00000000-0000-4000-8000-000000000002',sessionId:'00000000-0000-4000-8000-000000000003',customerName:'',discount:'0',paymentMethod:'CASH',tendered:'0',items:[
  {productId:id,quantity:2,discountPercent:'15'},
  {productId:other,quantity:3,discountPercent:'0'},
 ]});
 const updated=adjustDraftPrices(draft,[{productId:id,price:'105,50'}]);
 expect(updated.items[0]).toMatchObject({finalUnitPrice:'105.50',discountPercent:'0',discountAmount:'0',discountType:'AMOUNT'});
 expect(updated.items[1]).toEqual(draft.items[1]);
 expect(()=>adjustDraftPrices(draft,[{productId:id,price:'100'},{productId:id,price:'110'}])).toThrow('más de una vez');
});
it('la autorización solo corresponde al cajero, ticket y ubicación aprobados, y se usa una vez',async()=>{
 const actor={id:'cajero',active:true,permissions:['sales.use'],locationIds:['ubicacion']};
 const approved={status:'ADJUSTED',usedAt:null,requestedById:actor.id,assignedToId:'supervisor',approvedById:'supervisor',
  locationId:'ubicacion',fingerprint:'ticket',expiresAt:new Date(Date.now()+30000),payload:{items:[]}};
 const reviewer={id:'supervisor',active:true,roles:[{role:{permissions:[{permissionKey:'sales.approve'}]}}],locations:[{locationId:'ubicacion'}]};
 let row:Omit<typeof approved,"usedAt">&{usedAt:Date|null}=approved;
 const tx={$queryRaw:async()=>{},priceApproval:{findUnique:async()=>row},user:{findFirst:async()=>reviewer}};
 await expect(validateApproval(tx as never,actor,'solicitud','ticket','ubicacion')).resolves.toEqual(approved.payload);
 await expect(validateApproval(tx as never,actor,'solicitud','otro-ticket','ubicacion')).rejects.toThrow('no corresponde');
 await expect(validateApproval(tx as never,{...actor,id:'otro-cajero'},'solicitud','ticket','ubicacion')).rejects.toThrow('no corresponde');
 await expect(validateApproval(tx as never,actor,'solicitud','ticket','otra-ubicacion')).rejects.toThrow('no corresponde');
 row={...approved,usedAt:new Date()};
 await expect(validateApproval(tx as never,actor,'solicitud','ticket','ubicacion')).rejects.toThrow('utilizada');
});
it('rechaza costo desconocido y márgenes cero, negativos o fuera de rango',()=>{expect(()=>minimumSalePrice(null,'10')).toThrow('costo');for(const v of ['0','-1','1000.01','0.001'])expect(markupSchema.safeParse(v).success).toBe(false);expect(markupSchema.parse('10,25')).toBe('10.25');});
const product={price:'150',promotionalPrice:null,retailPrice2:'130',wholesalePrice:'120',maxRetailDiscount:'100',maxWholesaleDiscount:'100',allowManualPrice:true};const access={wholesaleCustomer:false,wholesaleOverride:false,manualAllowed:false};
it('registra una bonificación explícita como el descuento completo del precio regular',()=>{
 const line={quantity:2,priceMode:"RETAIL",discountPercent:"0",complimentary:true};
 expect(()=>priceLine(product,line,access)).toThrow("punto de venta");
 expect(priceLine({...product,promotionalPrice:"125"},line,{...access,allowComplimentary:true}))
  .toMatchObject({unitPrice:"150.00",discount:30000,total:0,discountUnitAmount:"150.00"});
 expect(()=>priceLine(product,{...line,complimentary:false,discountPercent:"100"},access)).toThrow("mayor que cero");
});
it('general 2 usa su precio configurado y valida que exista',()=>{expect(priceLine(product,{quantity:1,priceMode:'RETAIL2',discountPercent:'0'},access)).toMatchObject({unitPrice:'130.00',priceMode:'RETAIL2'});expect(()=>priceLine({...product,retailPrice2:null},{quantity:1,priceMode:'RETAIL2',discountPercent:'0'},access)).toThrow('general 2');});
it('el descuento aprobado no evita el mínimo, tampoco el precio manual autorizado',()=>{for(const line of [{quantity:1,priceMode:'RETAIL',discountPercent:'30'},{quantity:1,priceMode:'MANUAL',discountPercent:'0',manualPrice:'109.99'}]){const priced=priceLine(product,line,{...access,manualAllowed:true});expect(()=>assertMinimumSale(priced.total,1,'100','10')).toThrow('mínimo');}});
it('manual exige permiso directo y un precio explícito',()=>{expect(()=>priceLine(product,{quantity:1,priceMode:'MANUAL',discountPercent:'0',manualPrice:'120'},access)).toThrow('permiso directo');expect(()=>priceLine(product,{quantity:1,priceMode:'MANUAL',discountPercent:'0'},{...access,manualAllowed:true})).toThrow('Indica');});
