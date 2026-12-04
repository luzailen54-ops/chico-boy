import {db} from "@/infrastructure/database";
import {backupTick} from "./service";
const state=globalThis as unknown as {backupTimer?:ReturnType<typeof setInterval>;backupBusy?:boolean};
export function startBackupWorker(){if(state.backupTimer)return;const tick=async()=>{if(state.backupBusy)return;state.backupBusy=true;try{await backupTick(db);}catch{console.error("No se pudo revisar la cola de respaldos.");}finally{state.backupBusy=false;}};state.backupTimer=setInterval(()=>{void tick();},10000);state.backupTimer.unref();void tick();}
