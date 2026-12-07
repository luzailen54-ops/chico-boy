import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {confirmSale,receiveGoods,openCash,closeCash,initializeCost,prepareCashOpening,confirmCashOpening} from '../src/modules/pos/operations.ts';
import {CASH_OPENING_PERMISSION,ROLE_DEFINITIONS} from '../src/modules/identity/policy.ts';
export async function run(origin,cookie,db){
 if(process.env.LOCAL_CHECK!=='1'||!process.env.LOCAL_DATA_DIR||resolve(process.env.LOCAL_DATA_DIR)===resolve('.local'))throw new Error('Esta verificación exige una base local independiente.');
 const tag=randomUUID(),adminUser=await db.user.findUniqueOrThrow({where:{email:'admin@chicoboy.local'}});
 const admin={id:adminUser.id,active:true,permissions:[...ROLE_DEFINITIONS.SUPERADMIN.permissions,CASH_OPENING_PERMISSION],locationIds:[]};
 const location=await db.location.findUniqueOrThrow({where:{code:'MAIN'}}),register=await db.cashRegister.findUniqueOrThrow({where:{code:'CAJA-01'}});
 const brand=await db.brand.create({data:{name:'Prueba POS '+tag,slug:'pos-'+tag}}),category=await db.category.create({data:{name:'Prueba POS '+tag,slug:'pos-'+tag}});
 const product=await db.product.create({data:{sku:('POS-'+tag).toUpperCase(),slug:'pos-'+tag,name:'Producto POS '+tag,brandId:brand.id,categoryId:category.id,price:'100',promotionalPrice:'80',maxRetailDiscount:'6.25',active:true}});
 async function action(path,predicate,fields,success='saved=1'){
  const page=await fetch(origin+path,{headers:{cookie}});assert.equal(page.status,200,path);const html=await page.text();const forms=html.match(/<form\b[\s\S]*?<\/form>/g)||[];const form=forms.find(predicate);assert.ok(form,'Formulario '+path);const name=form.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];assert.ok(name,'Acción '+path);const body=new FormData();body.set(name,'');for(const [k,v] of Object.entries(fields))body.set(k,v);const res=await fetch(origin+path,{method:'POST',headers:{cookie,Origin:origin},body,redirect:'manual'});assert.equal(res.status,303);assert.ok(res.headers.get('location')?.includes(success),res.headers.get('location'));return res.headers.get('location');
 }
 await action('/admin/negocio',f=>f.includes('name="rnc"'),{name:'Negocio POS de prueba',rnc:'',address:'Dirección de prueba'});
 await action('/admin/negocio',f=>f.includes('Crear sucursal'),{code:'T-'+tag.slice(0,8).toUpperCase(),name:'Sucursal de prueba'});
 const other=await db.location.findFirstOrThrow({where:{branch:{code:'T-'+tag.slice(0,8).toUpperCase()}}});
 await action('/admin/negocio',f=>f.includes('Crear caja'),{locationId:location.id,code:'T-'+tag.slice(0,8).toUpperCase(),name:'Caja de prueba'});
 const secondRegister=await db.cashRegister.findUniqueOrThrow({where:{code:'T-'+tag.slice(0,8).toUpperCase()}});
 const rkey=randomUUID();
 await action('/admin/entradas',f=>f.includes('name="items"'),{key:rkey,locationId:location.id,supplier:'Proveedor de prueba',reference:'COMPRA-1-'+tag,items:JSON.stringify([{productId:product.id,quantity:10,cost:'50'}])});
 const r1=await db.goodsReceipt.findUniqueOrThrow({where:{key:rkey}});assert.equal(r1.total.toFixed(2),'500.00');
 const repeated=await receiveGoods(db,admin,{key:rkey,locationId:location.id,supplier:'Proveedor de prueba',reference:'COMPRA-1-'+tag,items:[{productId:product.id,quantity:10,cost:'50'}]});assert.equal(repeated.id,r1.id);
 await assert.rejects(receiveGoods(db,admin,{key:randomUUID(),locationId:location.id,supplier:'Proveedor de prueba',reference:'COMPRA-1-'+tag,items:[{productId:product.id,quantity:10,cost:'50'}]}),/misma referencia/);
 await receiveGoods(db,admin,{key:randomUUID(),locationId:location.id,supplier:'Proveedor de prueba',reference:'COMPRA-2-'+tag,items:[{productId:product.id,quantity:10,cost:'70'}]});
 const balance=()=>db.stockBalance.findUniqueOrThrow({where:{productId_locationId:{productId:product.id,locationId:location.id}}});assert.equal((await balance()).averageCost.toFixed(4),'60.0000');assert.equal((await balance()).onHand,20);
 await action('/admin/pos',f=>f.includes('name="registerId"'),{registerId:register.id,openingAmount:'500'});
 const session=await db.cashSession.findFirstOrThrow({where:{openedById:admin.id,closedAt:null}});
 await assert.rejects(openCash(db,admin,secondRegister.id,'0'),/sesión abierta/);
 const skey=randomUUID(),salePayload={key:skey,sessionId:session.id,customerName:'Cliente POS',discount:'0',paymentMethod:'CASH',tendered:'200',items:[{productId:product.id,quantity:2,discountPercent:"6.25"}]};
 const ticketPath=await action('/admin/pos',f=>f.includes('name="items"'),{...salePayload,items:JSON.stringify(salePayload.items)},'/admin/pos/ventas/');
 const sale=await db.posSale.findUniqueOrThrow({where:{key:skey},include:{items:true}});assert.equal(sale.total.toFixed(2),'150.00');assert.equal(sale.costTotal.toFixed(2),'120.00');assert.equal(sale.change.toFixed(2),'50.00');assert.equal((await balance()).onHand,18);
 assert.equal((await confirmSale(db,admin,salePayload)).id,sale.id);assert.equal((await balance()).onHand,18);
 const ticket=await fetch(origin+ticketPath,{headers:{cookie}});assert.equal(ticket.status,200);assert.ok((await ticket.text()).includes('SIN VALOR FISCAL'));
 await assert.rejects(confirmSale(db,admin,{...salePayload,key:randomUUID(),items:[{productId:product.id,quantity:19}]}),/insuficientes/);
 await assert.rejects(confirmSale(db,admin,{...salePayload,key:randomUUID(),tendered:'1'}),/insuficiente/);assert.equal((await balance()).onHand,18);
 await db.stockBalance.update({where:{productId_locationId:{productId:product.id,locationId:location.id}},data:{reserved:17}});
 await assert.rejects(confirmSale(db,admin,{...salePayload,key:randomUUID()}),/insuficientes/);
 await db.stockBalance.update({where:{productId_locationId:{productId:product.id,locationId:location.id}},data:{reserved:0}});
 const cardKey=randomUUID();await action('/admin/pos',f=>f.includes('name="items"'),{key:cardKey,sessionId:session.id,customerName:'Tarjeta',discount:'0',paymentMethod:'CARD',items:JSON.stringify(salePayload.items.map(i=>({...i,discountPercent:"0"})))},'/admin/pos/ventas/');const card=await db.posSale.findUniqueOrThrow({where:{key:cardKey}});assert.equal(card.total.toFixed(2),'160.00');assert.equal(card.change.toFixed(2),'0.00');assert.equal((await balance()).onHand,16);
 const transferBank=await db.bank.create({data:{name:'Banco POS '+tag}});const transferKey=randomUUID();await action('/admin/pos',f=>f.includes('name="items"'),{key:transferKey,sessionId:session.id,customerName:'Transferencia',discount:'0',paymentMethod:'TRANSFER',payments:JSON.stringify([{method:'TRANSFER',amount:'160',bankId:transferBank.id}]),items:JSON.stringify(salePayload.items.map(i=>({...i,discountPercent:"0"})))},'/admin/pos/ventas/');const transfer=await db.posSale.findUniqueOrThrow({where:{key:transferKey}});assert.equal(transfer.total.toFixed(2),'160.00');assert.equal(transfer.change.toFixed(2),'0.00');assert.equal((await balance()).onHand,14);
 const legacy=await db.product.create({data:{sku:('OLD-'+tag).toUpperCase(),slug:'old-'+tag,name:'Existencia anterior',brandId:brand.id,categoryId:category.id,price:'20'}});
 await db.stockBalance.create({data:{productId:legacy.id,locationId:location.id,onHand:3}});
 await assert.rejects(confirmSale(db,admin,{...salePayload,key:randomUUID(),discount:'0',items:[{productId:legacy.id,quantity:1}]}),/costo inicial/);
 await action('/admin/entradas',f=>f.includes('name="cost"'),{productId:legacy.id,locationId:location.id,cost:'12.5'});
 await assert.rejects(initializeCost(db,admin,legacy.id,location.id,'10'),/una vez/);
 assert.equal((await db.stockBalance.findUniqueOrThrow({where:{productId_locationId:{productId:legacy.id,locationId:location.id}}})).onHand,3);
 const role=await db.role.findUniqueOrThrow({where:{key:'CASHIER'}});
 const user2=await db.user.create({data:{
  name:'Cajero de prueba',email:`pos-${tag}@test.local`,
  roles:{create:{roleId:role.id}},locations:{create:{locationId:location.id}},
 }}),cashier={id:user2.id,active:true,permissions:[...ROLE_DEFINITIONS.CASHIER.permissions],locationIds:[location.id]};
 await assert.rejects(receiveGoods(db,cashier,{key:randomUUID(),locationId:location.id,supplier:'Proveedor',reference:'X',items:[{productId:product.id,quantity:1,cost:'1'}]}),/permiso/);
 await assert.rejects(openCash(db,cashier,secondRegister.id,'0'),/permiso/);
 const supervisor={...admin,permissions:[...ROLE_DEFINITIONS.SUPERVISOR.permissions,CASH_OPENING_PERMISSION],locationIds:[other.id]};
 await assert.rejects(prepareCashOpening(db,supervisor,cashier.id,secondRegister.id,'0'),/Ubicación/);
 const firstOpening=await prepareCashOpening(db,admin,cashier.id,secondRegister.id,'10');
 assert.equal(await confirmCashOpening(db,cashier,firstOpening.revision,'0'),false);
 assert.equal(await db.cashSession.count({where:{registerId:secondRegister.id,closedAt:null}}),0);
 await assert.rejects(confirmCashOpening(db,cashier,firstOpening.revision,'10'),/pendiente de revisión/);
 const revisedOpening=await prepareCashOpening(db,admin,cashier.id,secondRegister.id,'0');
 await assert.rejects(confirmCashOpening(db,cashier,firstOpening.revision,'0'),/preparación cambió/);
 const approvals=await Promise.allSettled([
  confirmCashOpening(db,cashier,revisedOpening.revision,'0'),
  confirmCashOpening(db,cashier,revisedOpening.revision,'0'),
 ]);
 assert.equal(approvals.filter(result=>result.status==='fulfilled'&&result.value).length,1);
 const session2=await db.cashSession.findFirstOrThrow({where:{registerId:secondRegister.id,openedById:cashier.id,closedAt:null}});
 const scarce=await db.product.create({data:{sku:('LAST-'+tag).toUpperCase(),slug:'last-'+tag,name:'Última unidad',brandId:brand.id,categoryId:category.id,price:'50'}});
 await receiveGoods(db,admin,{key:randomUUID(),locationId:location.id,supplier:'Proveedor',reference:'LAST-'+tag,items:[{productId:scarce.id,quantity:1,cost:'10'}]});
 const race=await Promise.allSettled([confirmSale(db,admin,{...salePayload,key:randomUUID(),discount:'0',items:[{productId:scarce.id,quantity:1}]}),confirmSale(db,cashier,{...salePayload,key:randomUUID(),sessionId:session2.id,discount:'0',items:[{productId:scarce.id,quantity:1}]})]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.equal((await db.stockBalance.findUniqueOrThrow({where:{productId_locationId:{productId:scarce.id,locationId:location.id}}})).onHand,0);
 const fractional=await db.product.create({data:{sku:('FRAC-'+tag).toUpperCase(),slug:'frac-'+tag,name:'Costo fraccionario',brandId:brand.id,categoryId:category.id,price:'10'}});
 for(const [index,cost] of ['0.3333','0.3334'].entries())await receiveGoods(db,admin,{key:randomUUID(),locationId:location.id,supplier:'Proveedor',reference:'FRACTION-'+index+'-'+tag,items:[{productId:fractional.id,quantity:1,cost}]});
 await confirmSale(db,admin,{...salePayload,key:randomUUID(),discount:'0',items:[{productId:fractional.id,quantity:1}]});
 const ownSales=await db.posSale.aggregate({where:{sessionId:session.id,paymentMethod:'CASH'},_sum:{total:true}});const expected=500+Number(ownSales._sum.total??0);
 await action('/admin/pos',f=>f.includes('name="countedAmount"'),{sessionId:session.id,countedAmount:String(expected-5)},'closed=1');
 const closed=await db.cashSession.findUniqueOrThrow({where:{id:session.id}});assert.equal(Number(closed.expectedAmount),expected);assert.equal(closed.difference.toFixed(2),'-5.00');
 await assert.rejects(confirmSale(db,admin,{...salePayload,key:randomUUID()}),/cerrada/);
 assert.equal((await confirmSale(db,admin,salePayload)).id,sale.id);
 await closeCash(db,cashier,session2.id,'0');
 const entries=await db.journalEntry.findMany({include:{lines:true}});for(const e of entries)assert.equal(e.lines.reduce((s,l)=>s+Math.round(Number(l.debit)*100)-Math.round(Number(l.credit)*100),0),0,e.description);
 await assert.rejects(db.posSale.update({where:{id:sale.id},data:{total:'1'}}));
 await assert.rejects(db.journalEntry.create({data:{sourceKey:'bad-'+tag,description:'Asiento incompleto',createdById:admin.id}}));
 const inventoryLedger=entries.flatMap(e=>e.lines).filter(l=>l.account==='1201').reduce((s,l)=>s+Math.round(Number(l.debit)*100)-Math.round(Number(l.credit)*100),0);
 const stock=await db.stockBalance.findMany({where:{averageCost:{not:null}}});const inventoryValue=stock.reduce((s,b)=>s+Math.round(Number(b.averageCost)*b.onHand*100),0);assert.equal(inventoryLedger,inventoryValue);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(const type of ['sales','receipts','valuation','products','count','negative','cash']){const path=`/admin/reportes?type=${type}&from=${today}&to=${today}`;const res=await fetch(origin+path,{headers:{cookie}});assert.equal(res.status,200,path);const text=await res.text();assert.ok(!text.includes('Internal Server Error'));const exp=await fetch(origin+`/api/admin/reportes?type=${type}&from=${today}&to=${today}`,{headers:{cookie}});assert.equal(exp.status,200,type);assert.ok(exp.headers.get('content-type').includes('text/csv'));}
 const anonymous=await fetch(origin+'/api/admin/reportes');assert.equal(anonymous.status,401);
 const account=await fetch(origin+`/admin/contabilidad?from=${today}&to=${today}`,{headers:{cookie}});assert.equal(account.status,200);assert.ok((await account.text()).includes('Ventas netas'));
 const numbered=await fetch(origin+`/admin/pos/ventas/numero-${sale.number}`,{headers:{cookie}});assert.equal(numbered.status,200);
 console.log('POS VERIFICADO: configuración, CSV de 7 reportes, entradas y costo promedio, caja, cobro/ticket HTTP, inventario, reservas, idempotencia, carrera entre cajas, arqueo, permisos, asientos balanceados e inmutables y conciliación de inventario. Base exclusiva de prueba; no se modificaron datos del negocio.');
}
