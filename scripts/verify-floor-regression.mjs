import {run as regression} from './verify-clean-and-catalog.mjs';
import {run as exports} from './verify-export-guides.mjs';
import {run as writeoffs} from './verify-writeoffs.mjs';
export async function run(origin,cookie,db){try{await regression(origin,cookie,db);await exports(origin,cookie,db);await writeoffs(origin,cookie,db);console.log('REGRESIÓN COMPLETA CON PRECIO MÍNIMO APROBADA. Solo base aislada.');}catch(error){console.error(error.stack);throw error;}}
