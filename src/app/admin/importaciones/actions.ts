"use server";
import { uploadImport, previewImport, applyImport } from "@/modules/imports/service";
import { FIELDS } from "@/modules/imports/mapping";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
function message(error:unknown) {
  if(error instanceof Error && !("code" in error) && error.name!=="ZodError" && error.message.length<250) return error.message;
  return "No se pudo completar. Revisa los datos, tus permisos y el estado de la importación.";
}
export async function uploadAction(form:FormData) {
  let id="";let error="";
  try { const delimiter=form.get("delimiter"); if(delimiter!=="," && delimiter!==";" && delimiter!=="\t") throw new Error("Selecciona un separador válido."); id=(await uploadImport(form.get("file") as File,delimiter)).id; } catch(e) {error=message(e);}
  redirect(id ? `/admin/importaciones/${id}` : `/admin/importaciones?error=${encodeURIComponent(error)}`);
}
export async function previewAction(form:FormData) {
  const id=String(form.get("id"));let error="";
  try { const columns=Object.fromEntries(FIELDS.map(field=>{const value=form.get(`map_${field}`);return [field,value===null||value===""?null:Number(value)];})); await previewImport(id,{sheet:Number(form.get("sheet")),columns}); } catch(e){error=message(e);}
  revalidatePath(`/admin/importaciones/${id}`);redirect(`/admin/importaciones/${id}${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}
export async function applyAction(form:FormData) {
  const id=String(form.get("id"));let error="";
  try { await applyImport(id,String(form.get("version"))); }catch(e){error=message(e);}
  revalidatePath("/admin/importaciones");revalidatePath("/admin/catalogo");revalidatePath("/catalogo");revalidatePath("/producto","layout");
  redirect(`/admin/importaciones/${id}${error ? `?error=${encodeURIComponent(error)}` : ""}`);
}
