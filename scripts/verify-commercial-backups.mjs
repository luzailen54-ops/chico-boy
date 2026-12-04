import {run as commercial} from './verify-commercial.mjs';
import {run as backups} from './verify-backups-movement.mjs';
export async function run(origin,cookie,db){await commercial(origin,cookie,db);await backups(origin,cookie,db);}
