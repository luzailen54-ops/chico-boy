import {it,expect,vi} from 'vitest';
const queries=vi.hoisted(()=>({sales:vi.fn(),payments:vi.fn(),cancellations:vi.fn().mockResolvedValue([]),refunds:vi.fn().mockResolvedValue([]),advances:vi.fn().mockResolvedValue([]),advanceRefunds:vi.fn().mockResolvedValue([])}));
vi.mock('@/infrastructure/database',()=>({db:{posSale:{groupBy:queries.sales},posPayment:{groupBy:queries.payments},saleCancellation:{groupBy:queries.cancellations},saleRefund:{groupBy:queries.refunds},layawayPayment:{groupBy:queries.advances},layawayRefund:{groupBy:queries.advanceRefunds}}}));
import {loadPaymentSummary} from '@/modules/pos/payment-summary';
it('limita anticipos y devoluciones al cajero y ubicación autorizados',async()=>{
 queries.sales.mockResolvedValue([]);queries.payments.mockResolvedValue([]);
 const session={register:{locationId:{in:['permitida']}}};
 await loadPaymentSummary({createdById:'cajero',session},{createdById:'supervisor',session});
 expect(queries.advances.mock.calls.at(-1)![0].where).toMatchObject({createdById:'cajero',session});
 expect(queries.advanceRefunds.mock.calls.at(-1)![0].where.cancellation).toMatchObject({createdById:'supervisor',session});
});
it('separa ventas mixtas y cobros netos, conserva el alcance y no limita filas',async()=>{
 queries.sales.mockResolvedValue([{paymentMethod:'MIXED',_count:1,_sum:{total:{toFixed:()=> '450.00'}}}]);
 queries.payments.mockResolvedValue([{method:'CASH',_sum:{amount:{toFixed:()=> '100.00'}}},{method:'TRANSFER',_sum:{amount:{toFixed:()=> '350.00'}}}]);
 const where={session:{register:{locationId:{in:['permitida']}}},paymentMethod:'MIXED'};
 const result=await loadPaymentSummary(where);
 expect(result.sales.find(s=>s.method==='MIXED')).toMatchObject({count:1,total:'450.00'});
 expect(result.sales.find(s=>s.method==='CASH')).toMatchObject({count:0,total:'0.00'});
 expect(result.payments.map(p=>p.total)).toEqual(['100.00','0.00','350.00']);
 expect(queries.sales).toHaveBeenCalledWith({by:['paymentMethod'],where,_sum:{total:true},_count:true});
 expect(queries.payments).toHaveBeenCalledWith({by:['method'],where:{sale:where,fromLayaway:false},_sum:{amount:true}});
});
it('muestra cero cuando no hay ventas',async()=>{queries.sales.mockResolvedValue([]);queries.payments.mockResolvedValue([]);const result=await loadPaymentSummary({});expect(result.sales.every(s=>s.count===0&&s.total==='0.00')).toBe(true);expect(result.payments.every(s=>s.total==='0.00')).toBe(true);});

it('descuenta devoluciones por fecha y caja de devolución sin duplicar pagos mixtos',async()=>{queries.sales.mockResolvedValue([{paymentMethod:'MIXED',_count:1,_sum:{total:{toFixed:()=> '450.00'}}}]);queries.payments.mockResolvedValue([{method:'CASH',_sum:{amount:{toFixed:()=> '100.00'}}},{method:'TRANSFER',_sum:{amount:{toFixed:()=> '350.00'}}}]);queries.cancellations.mockResolvedValue([{paymentMethod:'MIXED',_count:1,_sum:{total:{toFixed:()=> '450.00'}}}]);queries.refunds.mockResolvedValue([{method:'CASH',_sum:{amount:{toFixed:()=> '100.00'}}},{method:'TRANSFER',_sum:{amount:{toFixed:()=> '350.00'}}}]);const refundWhere={sessionId:'caja-actual'},result=await loadPaymentSummary({},refundWhere);expect(result.netTotal).toBe('0.00');expect(result.payments.every(p=>p.total==='0.00')).toBe(true);expect(result.sales.find(p=>p.method==='MIXED')).toMatchObject({count:1,cancelledCount:1,netTotal:'0.00'});expect(queries.refunds).toHaveBeenCalledWith({by:['method'],where:{cancellation:refundWhere},_sum:{amount:true}});});

it('incluye anticipos como cobros y sus devoluciones sin convertirlos en ventas',async()=>{queries.sales.mockResolvedValue([]);queries.payments.mockResolvedValue([]);queries.cancellations.mockResolvedValue([]);queries.refunds.mockResolvedValue([]);queries.advances.mockResolvedValue([{method:'CASH',_sum:{amount:{toFixed:()=> '100.00'}}}]);queries.advanceRefunds.mockResolvedValue([{method:'CASH',_sum:{amount:{toFixed:()=> '20.00'}}}]);const r=await loadPaymentSummary({sessionId:'caja'}, {sessionId:'devoluciones'});expect(r.netTotal).toBe('0.00');expect(r.payments[0]).toMatchObject({received:'100.00',refunded:'20.00',total:'80.00'});expect(queries.advances.mock.calls.at(-1)![0].where.sessionId).toBe('caja');expect(queries.advanceRefunds.mock.calls.at(-1)![0].where.cancellation.sessionId).toBe('devoluciones');});
