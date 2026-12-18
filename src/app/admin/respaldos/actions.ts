"use server";
import {db} from "@/infrastructure/database";
import {COST_READ} from "@/modules/identity/module-access";
import {requirePermission} from "@/modules/identity/access";
import {configureBackups,queueBackup,verifyBackup} from "@/modules/backups/service";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
export async function backupAction(form:FormData){let error="",message="";try{const actor=await requirePermission("settings.manage");await requirePermission(COST_READ);const action=String(form.get("action"));if(action==="create"){if(process.env.BACKUP_WORKER_ENABLED!=="1")throw Error("El servicio de respaldos no está habilitado en este servidor.");await queueBackup(db,actor);message="Respaldo solicitado. Se ejecutará en segundo plano.";}else if(action==="configure"){await configureBackups(db,actor,form.get("enabled")==="on",Number(form.get("hour")),Number(form.get("retention")));message="Programación guardada.";}else if(action==="verify"){await verifyBackup(db,actor,String(form.get("id")));message="Integridad del archivo comprobada. Una prueba de restauración sigue siendo recomendable.";}else throw Error("Acción inválida.");}catch(e){error=e instanceof Error&&!('code' in e)?e.message:"No se pudo completar la operación. Revisa el almacenamiento y el servicio de respaldos.";}revalidatePath("/admin/respaldos");redirect("/admin/respaldos?"+new URLSearchParams(error?{error}:{message}));}
