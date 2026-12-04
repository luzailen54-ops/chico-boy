import {run as exports} from './verify-export-guides.mjs';
import {run as writeoffs} from './verify-writeoffs.mjs';
export async function run(origin,cookie,db){await exports(origin,cookie,db);await writeoffs(origin,cookie,db);console.log('REGRESIÓN DE EXPORTACIONES Y BAJAS APROBADA. Solo base aislada.');}
