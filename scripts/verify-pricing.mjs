import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {confirmSale,receiveGoods,openCash,closeCash} from '../src/modules/pos/operations.ts';
import {requestPriceApproval,decidePriceApproval} from '../src/modules/pos/approvals.ts';
import {previewStock,applyStock} from '../src/modules/imports/stock.ts';
import {parseImport} from '../src/modules/imports/parser.ts';
import {run as verifyStock} from './verify-stock-import.mjs';
import {run as verifyPos} from './verify-pos.mjs';
export async function run(origin,cookie,db){
 if(process.env.LOCAL_CHECK!=='1'||!process.env.LOCAL_DATA_DIR||resolve(process.env.LOCAL_DATA_DIR)===resolve('.local'))throw Error('Usa una base independiente.');
 async function principal(id){const u=await db.user.findUniqueOrThrow({where:{id},include:{roles:{include:{role:{include:{permissions:true}}}},locations:true}});return {id:u.id,active:u.active,permissions:[...new Set(u.roles.flatMap(r=>r.role.permissions.map(p=>p.permissionKey)))],locationIds:u.locations.map(l=>l.locationId)};}
 const adminUser=await db.user.findUniqueOrThrow({where:{email:'admin@chicoboy.local'}}),admin=await principal(adminUser.id),location=await db.location.findUniqueOrThrow({where:{code:'MAIN'}}),tag=randomUUID();
 assert.ok(admin.permissions.includes('sales.approve'));
 for(const path of ['/admin/usuarios','/admin/clientes','/admin/autorizaciones'])assert.equal((await fetch(origin+path,{headers:{cookie}})).status,200,path);
 async function action(path,predicate,fields,auth=cookie,success='saved=1'){
  const page=await fetch(origin+path,{headers:{cookie:auth}});assert.equal(page.status,200,path);const html=await page.text(),form=(html.match(/<form\b[\s\S]*?<\/form>/g)||[]).find(predicate);assert.ok(form,path);const name=form.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];assert.ok(name);const body=new FormData();body.set(name,'');for(const [k,v] of Object.entries(fields)){for(const item of Array.isArray(v)?v:[v])body.append(k,item);}const res=await fetch(origin+path,{method:'POST',headers:{cookie:auth,Origin:origin},body,redirect:'manual'});assert.equal(res.status,303);const target=res.headers.get('location');assert.ok(target?.includes(success),target);return target;
 }
 // Regression of stock migration, journals and the previous POS flows.
 await verifyStock(origin,cookie,db);await verifyPos(origin,cookie,db);
 const password='Pricing-'+randomUUID(),email='cash-'+tag+'@test.local';
 await action('/admin/usuarios',f=>f.includes('name="password"'),{name:'Cajero precios '+tag,email,password,role:'CASHIER',active:'on',locationIds:location.id});
 const user=await db.user.findUniqueOrThrow({where:{email}});let cashier=await principal(user.id);assert.ok(!cashier.permissions.includes('sales.price.manual'));assert.ok(cashier.locationIds.includes(location.id));
 async function login(){const res=await fetch(origin+'/api/auth/sign-in/email',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({email,password})});assert.equal(res.status,200);return res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
 let cashierCookie=await login();
 const before=await db.customer.count();
 await action('/admin/clientes',f=>f.includes('name="wholesale"'),{name:'Mayorista '+tag,phone:'8090000000',email:'',active:'on',wholesale:'on'});assert.equal(await db.customer.count(),before+1);
 const wholesale=await db.customer.findFirstOrThrow({where:{name:'Mayorista '+tag}});assert.equal(wholesale.wholesale,true);
 await action('/admin/clientes',f=>f.includes('name="wholesale"'),{name:'General '+tag,phone:'8090000001',email:'',active:'on'});const retail=await db.customer.findFirstOrThrow({where:{name:'General '+tag}});
 const brand=await db.brand.create({data:{name:'Precios '+tag,slug:'price-'+tag}}),category=await db.category.create({data:{name:'Precios '+tag,slug:'price-'+tag}}),product=await db.product.create({data:{sku:('PRICE-'+tag).toUpperCase(),slug:'price-'+tag,name:'Producto con reglas '+tag,brandId:brand.id,categoryId:category.id,price:'100'}});
 await action('/admin/entradas',f=>f.includes('name="items"'),{key:randomUUID(),locationId:location.id,supplier:'Proveedor precios',reference:'PRICE-'+tag,items:JSON.stringify([{productId:product.id,quantity:100,cost:'40',pricing:{wholesalePrice:'85',maxRetailDiscount:'10',maxWholesaleDiscount:'5',allowManualPrice:true}}])});
 assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).wholesalePrice.toFixed(2),'85.00');
 await action('/admin/catalogo?edit='+product.id,f=>f.includes('name="sku"'),{id:product.id,sku:product.sku,name:product.name,slug:product.slug,brandId:brand.id,categoryId:category.id,price:'100',promotionalPrice:'',wholesalePrice:'80',maxRetailDiscount:'10',maxWholesaleDiscount:'5',allowManualPrice:'on',shortDescription:'',description:'',active:'on'});
 assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).wholesalePrice.toFixed(2),'80.00');
 const session=await openCash(db,cashier,'main','0'),base={key:randomUUID(),sessionId:session.id,customerName:retail.name,customerId:retail.id,discount:'0',paymentMethod:'CARD',tendered:'0',items:[{productId:product.id,quantity:2,discountPercent:'10'}]};
 const balance=async()=>db.stockBalance.findUniqueOrThrow({where:{productId_locationId:{productId:product.id,locationId:location.id}}});
 await assert.rejects(confirmSale(db,cashier,{...base,items:[{...base.items[0],discountPercent:'10.01'}]}),/máximo aprobado/);assert.equal((await balance()).onHand,100);
 const sale=await confirmSale(db,cashier,base);assert.equal(sale.subtotal.toFixed(2),'200.00');assert.equal(sale.discount.toFixed(2),'20.00');assert.equal(sale.total.toFixed(2),'180.00');assert.equal((await balance()).onHand,98);assert.equal((await confirmSale(db,cashier,base)).id,sale.id);
 await assert.rejects(confirmSale(db,cashier,{...base,key:randomUUID(),discount:'1'}),/por producto/);
 const wholesalePayload={...base,key:randomUUID(),items:[{productId:product.id,quantity:1,priceMode:'WHOLESALE',discountPercent:'5'}]};
 await assert.rejects(confirmSale(db,cashier,wholesalePayload),/cliente|mayorista/);
 const wholesaleSale=await confirmSale(db,cashier,{...wholesalePayload,key:randomUUID(),customerId:wholesale.id,customerName:wholesale.name});assert.equal(wholesaleSale.total.toFixed(2),'76.00');
 const request=await requestPriceApproval(db,cashier,wholesalePayload,'Excepción comercial para cliente general');assert.equal(request.payload.items[0].unitPrice,'80.00');assert.equal(request.payload.items[0].lineTotal,'76.00');const approvalHtml=await (await fetch(origin+'/admin/autorizaciones',{headers:{cookie}})).text();assert.ok(approvalHtml.includes('importe RD$ 76.00'));
 await assert.rejects(confirmSale(db,cashier,{...wholesalePayload,approvalId:request.id}),/autorización/);
 await assert.rejects(decidePriceApproval(db,cashier,request.id,true),/permiso/);
 await action('/admin/autorizaciones',f=>f.includes(`value="${request.id}"`),{id:request.id,decision:'approve'},cookie,'/admin/autorizaciones');
 await assert.rejects(confirmSale(db,cashier,{...wholesalePayload,approvalId:request.id,items:[{...wholesalePayload.items[0],quantity:2}]}),/autorización/);
 const approvedSale=await confirmSale(db,cashier,{...wholesalePayload,approvalId:request.id});assert.equal(approvedSale.total.toFixed(2),'76.00');assert.ok((await db.priceApproval.findUniqueOrThrow({where:{id:request.id}})).usedAt);assert.equal((await confirmSale(db,cashier,{...wholesalePayload,approvalId:request.id})).id,approvedSale.id);
 const manual={...base,key:randomUUID(),items:[{productId:product.id,quantity:1,manualPrice:'65',discountPercent:'0'}]};
 await assert.rejects(confirmSale(db,cashier,manual),/manual/);
 await assert.rejects(requestPriceApproval(db,cashier,manual,'Precio manual por acuerdo comercial'),/permiso directo/);
 const expiredPayload={...wholesalePayload,key:randomUUID()},expired=await requestPriceApproval(db,cashier,expiredPayload,'Solicitud que vencerá para la prueba');await decidePriceApproval(db,admin,expired.id,true);await db.priceApproval.update({where:{id:expired.id},data:{expiresAt:new Date(Date.now()-1000)}});await assert.rejects(confirmSale(db,cashier,{...expiredPayload,approvalId:expired.id}),/venció/);
 const rejectedPayload={...wholesalePayload,key:randomUUID()},rejected=await requestPriceApproval(db,cashier,rejectedPayload,'Solicitud rechazada de prueba');await decidePriceApproval(db,admin,rejected.id,false);await assert.rejects(confirmSale(db,cashier,{...rejectedPayload,approvalId:rejected.id}),/autorización/);
 const changedPayload={...wholesalePayload,key:randomUUID()},changed=await requestPriceApproval(db,cashier,changedPayload,'Reglas que cambiarán después de autorizar');await decidePriceApproval(db,admin,changed.id,true);await db.product.update({where:{id:product.id},data:{maxRetailDiscount:'9'}});await assert.rejects(confirmSale(db,cashier,{...changedPayload,approvalId:changed.id}),/autorización/);
 await assert.rejects(requestPriceApproval(db,cashier,{...base,key:randomUUID(),items:[{...base.items[0],discountPercent:'99'}]},'No se autoriza exceder el mínimo al costo'),/mínimo/);
 const scopeLess={...admin,permissions:['sales.approve'],locationIds:[]},scopeRequest=await requestPriceApproval(db,cashier,{...wholesalePayload,key:randomUUID()},'Revisar ubicación autorizada');await assert.rejects(decidePriceApproval(db,scopeLess,scopeRequest.id,true),/Ubicación/);
 const posPage=await fetch(origin+'/admin/pos',{headers:{cookie:cashierCookie}});assert.equal(posPage.status,200);assert.ok((await posPage.text()).includes('Cliente registrado'));
 // Direct permission delegated by administrator; changing a profile terminates old sessions.
 await action('/admin/usuarios?edit='+user.id,f=>f.includes('name="password"'),{id:user.id,name:user.name,email,password:'',role:'CASHIER',active:'on',locationIds:location.id,'sales.price.manual':'on'});cashier=await principal(user.id);assert.ok(cashier.permissions.includes('sales.price.manual'));assert.equal(await db.session.count({where:{userId:user.id}}),0);cashierCookie=await login();
 const direct=await confirmSale(db,cashier,{...manual,key:randomUUID()});assert.equal(direct.total.toFixed(2),'65.00');
 await assert.rejects(receiveGoods(db,{...cashier,permissions:[...cashier.permissions,'inventory.manage']},{key:randomUUID(),locationId:location.id,supplier:'Sin permiso',reference:tag,items:[{productId:product.id,quantity:1,cost:'40',pricing:{maxRetailDiscount:'90'}}]}),/permiso/);
 // Optional pricing columns preserve omitted fields and can update loaded products.
 const source=await parseImport(Buffer.from('Código,Cantidad,Costo,Precio mayorista,Descuento general,Descuento mayorista,Precio manual\n'+product.sku+',0,,70,8,3,no\n'),'reglas.csv');const job=await db.importJob.create({data:{createdById:admin.id,storageKey:randomUUID()+'.json',columnMap:{kind:'STOCK'}}});await previewStock(db,admin,job.id,source,{kind:'STOCK',locationId:location.id,sheet:0,existingMode:'KEEP',columns:{sku:0,quantity:1,cost:2,wholesalePrice:3,maxRetailDiscount:4,maxWholesaleDiscount:5,allowManualPrice:6}});const preview=await db.importJob.findUniqueOrThrow({where:{id:job.id},include:{rows:true}});assert.equal(preview.rows[0].action,'UPDATE');await applyStock(db,admin,job.id,preview.updatedAt.toISOString());const updated=await db.product.findUniqueOrThrow({where:{id:product.id}});assert.equal(updated.wholesalePrice.toFixed(2),'70.00');assert.equal(updated.maxRetailDiscount.toFixed(2),'8.00');assert.equal(updated.maxWholesaleDiscount.toFixed(2),'3.00');assert.equal(updated.allowManualPrice,false);
 await assert.rejects(confirmSale(db,cashier,{...manual,key:randomUUID()}),/no permite/);
 const ticket=await fetch(origin+'/admin/pos/ventas/'+sale.id,{headers:{cookie:cashierCookie}});assert.equal(ticket.status,200);assert.ok((await ticket.text()).includes('Descuento'));
 const entries=await db.journalEntry.findMany({include:{lines:true}});for(const entry of entries)assert.equal(entry.lines.reduce((n,l)=>n+Math.round(Number(l.debit)*100)-Math.round(Number(l.credit)*100),0),0);
 await closeCash(db,cashier,session.id,'0');
 console.log('PRECIOS VERIFICADOS: reglas opcionales en entrada/importación/edición, usuarios y clientes por HTTP, topes por línea, mayoristas registrados, excepciones aprobadas, precios manuales, rechazo sin permiso, firma del ticket, vencimiento, rechazo, uso único, cambios de reglas, revocación de sesiones, auditoría, tickets y contabilidad. Solo base de pruebas.');
}
