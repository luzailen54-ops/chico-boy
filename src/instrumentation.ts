export async function register(){
 if(process.env.NEXT_RUNTIME==="nodejs"&&process.env.NEXT_PHASE!=="phase-production-build"&&process.env.BACKUP_WORKER_ENABLED==="1"){
 const {startBackupWorker}=await import("./modules/backups/worker");startBackupWorker();
 }
}
