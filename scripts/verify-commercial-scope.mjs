import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {loadPaymentSummary} from '../src/modules/pos/payment-summary.ts';
export async function run(origin,cookie,db){
 if(process.env.LOCAL_CHECK!=='1'||!process.env.LOCAL_DATA_DIR||resolve(process.env.LOCAL_DATA_DIR)===resolve('.local'))throw Error('Solo base aislada');
 const user=await db.user.findFirstOrThrow({where:{email:{startsWith:'commercial-'}}});
 const own=await loadPaymentSummary({createdById:user.id},{createdById:user.id});
 assert.equal(own.advanceReceived,'160.00');assert.equal(own.advanceRefunded,'0.00');
 const hidden=await loadPaymentSummary({createdById:'no-autorizado'},{createdById:'no-autorizado'});
 assert.equal(hidden.advanceReceived,'0.00');assert.equal(hidden.advanceRefunded,'0.00');assert.ok(hidden.payments.every(p=>p.total==='0.00'));
 console.log('ALCANCE VERIFICADO CON DATOS REALES AISLADOS: anticipos y devoluciones limitados al usuario, sin cobros ajenos en su resumen.');
}
