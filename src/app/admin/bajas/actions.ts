"use server";
import {requirePermission} from "@/modules/identity/access";
import {db} from "@/infrastructure/database";
import {writeOffStock} from "@/modules/pos/writeoffs";
import {PosError} from "@/modules/pos/domain";
import {AccessError} from "@/shared/errors";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
export async function writeoffAction(form:FormData){let error="",id="";try{const actor=await requirePermission("inventory.writeoff","inventory"),document=await writeOffStock(db,actor,{key:form.get("key"),locationId:form.get("locationId"),productId:form.get("productId"),quantity:form.get("quantity"),category:form.get("category"),reason:form.get("reason"),reference:form.get("reference")??"",confirmed:form.get("confirmed")==="on"});id=document.id;}catch(e){error=e instanceof PosError||e instanceof AccessError?e.message:"No se registró la baja. Revisa producto, almacén, cantidad entera, motivo y confirmación.";}
 for(const path of ["/admin/bajas","/admin/inventario","/admin/contabilidad","/admin/reportes","/admin/pos","/catalogo"])revalidatePath(path);
 redirect(`/admin/bajas?${error?`error=${encodeURIComponent(error)}`:`saved=${encodeURIComponent(id)}`}`);
}
