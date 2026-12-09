import {it,expect,vi} from 'vitest';
import {returnPlan,cancellationSchema} from '@/modules/pos/cancellation-plan';
import {editReceipt} from '@/modules/pos/receipt-edit';
import {authorizeDrawerPrint,claimDrawerToken,issueDrawerToken,reportDrawerResult} from '@/modules/pos/drawer-opening';
it('reintegra unidades al costo original mezclándolo con el saldo actual',()=>{expect(returnPlan({quantity:5,cost:'20.0000'},{quantity:5,unitCost:'10.0000'},true)).toEqual({quantity:10,cost:'15.0000',delta:5000});});
it('mercancía no devuelta conserva existencia y costo',()=>{expect(returnPlan({quantity:4,cost:null},{quantity:2,unitCost:'20.0000'},false)).toEqual({quantity:4,cost:null,delta:0});});
it('valora devoluciones cuando no queda stock y rechaza saldo sin valorar o excesivo',()=>{expect(returnPlan({quantity:0,cost:null},{quantity:2,unitCost:'12.3456'},true)).toEqual({quantity:2,cost:'12.3456',delta:2469});expect(()=>returnPlan({quantity:1,cost:null},{quantity:1,unitCost:'10'},true)).toThrow('costo');expect(()=>returnPlan({quantity:1000000,cost:'1'},{quantity:1,unitCost:'1'},true)).toThrow('máxima');});
it('requiere motivo, confirmación y referencias de pagos identificados',()=>{const data={key:'00000000-0000-4000-8000-000000000001',saleId:'00000000-0000-4000-8000-000000000002',sessionId:'00000000-0000-4000-8000-000000000003',reason:'Error de factura',restock:true,confirmed:true,refunds:[{paymentId:'00000000-0000-4000-8000-000000000004',reference:''}]};expect(cancellationSchema.safeParse(data).success).toBe(true);expect(cancellationSchema.safeParse({...data,reason:' '}).success).toBe(false);expect(cancellationSchema.safeParse({...data,confirmed:false}).success).toBe(false);expect(cancellationSchema.safeParse({...data,refunds:[]}).success).toBe(false);});

it('edita los datos impresos y audita el cambio sin consultar una caja abierta',async()=>{
 const actor={id:'supervisor',active:true,permissions:['sales.cancel'],locationIds:['local']};
 const saleId='00000000-0000-4000-8000-000000000002';
 const input={saleId,version:'',customerName:'Cliente corregido',receiptCustomerPhone:'809-555-0123',receiptNote:'Entregado',reason:'Corrección de nombre',total:'0.01'};
 const sale={number:12,customerName:'Consumidor',receiptCustomerPhone:'',receiptNote:'',receiptEditedAt:null,cancellation:null,session:{register:{locationId:'local'}}};
 const tx={
  $queryRaw:vi.fn(),moduleSetting:{findUnique:async()=>({enabled:true})},userRole:{count:vi.fn().mockResolvedValue(1)},
  posSale:{findUnique:vi.fn().mockResolvedValue(sale),update:vi.fn()},auditEvent:{create:vi.fn()},
 };
 const db={$transaction:async (run:(value:typeof tx)=>Promise<void>)=>run(tx)};
 await editReceipt(db as never,actor,input);
 expect(tx.posSale.update).toHaveBeenCalledWith({where:{id:saleId},data:{
  customerName:input.customerName,receiptCustomerPhone:input.receiptCustomerPhone,receiptNote:input.receiptNote,receiptEditedAt:expect.any(Date),
 }});
 expect(tx.auditEvent.create).toHaveBeenCalledWith({data:expect.objectContaining({actorId:actor.id,action:'sale.receipt.edit',metadata:expect.objectContaining({reason:input.reason})})});
 await expect(editReceipt(db as never,{...actor,locationIds:['otra']},input)).rejects.toThrow('Ubicación');
 tx.posSale.findUnique.mockResolvedValueOnce({...sale,cancellation:{id:'anulada'}});
 await expect(editReceipt(db as never,actor,input)).rejects.toThrow('anulada');
 tx.posSale.findUnique.mockResolvedValueOnce({...sale,receiptEditedAt:new Date()});
 await expect(editReceipt(db as never,actor,input)).rejects.toThrow('cambió');
 tx.userRole.count.mockResolvedValueOnce(0);
 await expect(editReceipt(db as never,actor,input)).rejects.toThrow('Solo un administrador o supervisor');
 expect(tx.posSale.update).toHaveBeenCalledTimes(1);
});

it('una orden aprobada del cajón es de un solo uso y guarda solo el hash',async()=>{
 const actor={id:'cajero',active:true,permissions:['sales.use'],locationIds:['local']};
 const row={
  id:'solicitud',sessionId:'sesion',requestedById:actor.id,assignedToId:'supervisor',locationId:'local',status:'APPROVED',
  expiresAt:new Date(Date.now()+30000),tokenHash:null as string|null,tokenExpiresAt:null as Date|null,claimedAt:null as Date|null,
 };
 const tx={
  $queryRaw:vi.fn(),
  cashSession:{findFirst:async()=>({register:{locationId:'local'}})},moduleSetting:{findUnique:async()=>({enabled:true})},
  user:{findFirst:async()=>({id:'supervisor',active:true,roles:[{role:{permissions:[{permissionKey:'sales.approve'}]}}],locations:[{locationId:'local'}]})},
  drawerOpeningRequest:{
   findUnique:async ({where}:{where:{tokenHash?:string}})=>!where.tokenHash||where.tokenHash===row.tokenHash?row:null,
   update:async({data}:{data:Partial<typeof row>})=>Object.assign(row,data),
  },
  auditEvent:{create:vi.fn()},
 };
 const db={$transaction:async (run:(value:typeof tx)=>Promise<unknown>)=>run(tx)};
 const token=await issueDrawerToken(db as never,actor,row.id);
 expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
 expect(row.tokenHash).not.toBe(token);
 await expect(claimDrawerToken(db as never,token+"a")).rejects.toThrow('no disponible');
 await claimDrawerToken(db as never,token);
 expect(row.status).toBe('SENDING');
 await expect(claimDrawerToken(db as never,token)).rejects.toThrow('utilizada');
 await reportDrawerResult(db as never,token,true);
 expect(row.status).toBe('SENT');
 expect(row.tokenHash).toBeNull();
 await expect(issueDrawerToken(db as never,actor,row.id)).rejects.toThrow('no está disponible');
 row.status='APPROVED';
 const oldUsbToken=await issueDrawerToken(db as never,actor,row.id);
 await authorizeDrawerPrint(db as never,actor,row.id);
 expect(row.status).toBe('PRINT_REQUESTED');
 expect(row.tokenHash).toBeNull();
 await expect(claimDrawerToken(db as never,oldUsbToken)).rejects.toThrow('no disponible');
 await expect(authorizeDrawerPrint(db as never,actor,row.id)).rejects.toThrow('no está disponible');
});
