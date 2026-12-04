import {run as stock} from './verify-stock-import.mjs';
import {run as pos} from './verify-pos.mjs';
import {run as pricing} from './verify-final-price.mjs';
export async function run(origin,cookie,db){await stock(origin,cookie,db);await pos(origin,cookie,db);await pricing(origin,cookie,db);}
