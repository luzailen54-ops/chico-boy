import {resolve} from 'node:path';
import {closeCash} from '../src/modules/pos/operations.ts';
import {amount,units} from '../src/modules/pos/domain.ts';
import {run as verify} from './verify-catalog-bulk.mjs';
export async function run(origin,cookie,db){
 if(process.env.LOCAL_CHECK!=='1'||!process.env.LOCAL_DATA_DIR||resolve(process.env.LOCAL_DATA_DIR)===resolve('.local'))throw Error('Solo base aislada');
 for(const session of await db.cashSession.findMany({where:{closedAt:null}})){const cash=await db.posPayment.aggregate({where:{sale:{sessionId:session.id},method:'CASH'},_sum:{amount:true}});await closeCash(db,{id:session.openedById,active:true,permissions:['sales.use','inventory.all'],locationIds:[]},session.id,amount(units(session.openingAmount)+units(cash._sum.amount??0)));}
 console.log('Sesiones de verificaciones anteriores cerradas exclusivamente en la base aislada.');
 await verify(origin,cookie,db);
}
