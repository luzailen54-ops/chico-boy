"use server";
import { ProductConflict, saveClassification, saveProduct } from "@/modules/catalog/service";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
function errorText(error: unknown) {
  if(error instanceof ZodError) return "Revisa los campos: Código del producto, URL, nombres y precios deben ser válidos.";
  if(error instanceof Error && "code" in error && error.code === "P2002") return "Ese Código del producto o URL ya existe. Utiliza otro valor.";
  if(error instanceof Error && (error.message.startsWith("La imagen") || error.message.startsWith("Usa una"))) return error.message;
  return "No se pudo guardar. Revisa los datos y tus permisos.";
}
export async function classificationAction(form: FormData) {
  const kind = form.get("kind"); if(kind !== "brand" && kind !== "category") return;
  let savedId:string;
  try {
    const record=await saveClassification(kind, { id: form.get("id") || undefined, name: form.get("name"), active: form.get("active") === "on" });
    savedId=record.id;
  } catch(error) {
    const failure=error instanceof ZodError?"Escribe un nombre de 2 a 100 caracteres.":errorText(error);
    redirect(`/admin/catalogo?error=${encodeURIComponent(failure)}`);
  }
  revalidatePath("/catalogo"); revalidatePath("/admin/catalogo");
  revalidatePath("/admin/clasificaciones");
  redirect(`/admin/clasificaciones?${new URLSearchParams({kind,saved:savedId})}`);
}
export async function productAction(form: FormData) {
  let failure = "";
  try { await saveProduct({ id: form.get("id") || undefined, sku: form.get("sku"), name: form.get("name"), purchaseCost:form.get("purchaseCost")||null, brandId: form.get("brandId"), categoryId: form.get("categoryId"), price: form.get("price"), promotionalPrice: form.get("promotionalPrice") || null,
    retailPrice2:form.get("retailPrice2")||null,minMarkupPercent:form.get("minMarkupPercent")||null,maxRetailDiscountAmount:form.get("maxRetailDiscountAmount")||null,maxWholesaleDiscountAmount:form.get("maxWholesaleDiscountAmount")||null,wholesalePrice:form.get("wholesalePrice")||null,maxRetailDiscount:form.get("maxRetailDiscount")||null,maxWholesaleDiscount:form.get("maxWholesaleDiscount")||null,allowManualPrice:form.get("allowManualPrice")==="on",
    shortDescription: form.get("shortDescription"), description: form.get("description"), active: form.get("active") === "on", visible: form.get("visible") === "on", featured: form.get("featured") === "on" }, form.get("image") as File); }
  catch(error) {
    failure=error instanceof ProductConflict?error.message:error instanceof ZodError
      ?error.issues.find(issue=>issue.path[0]==="purchaseCost")?.message??"Revisa el código, el nombre y los precios del producto."
      :errorText(error);
  }
  revalidatePath("/catalogo"); revalidatePath("/producto", "layout"); revalidatePath("/admin/catalogo");
  const params=new URLSearchParams(failure?{error:failure}:{saved:"1"});if(form.get("listQ"))params.set("q",String(form.get("listQ")).slice(0,150));if(form.get("listPage"))params.set("page",String(form.get("listPage")));
  if(failure){params.set("productForm","1");if(form.get("id"))params.set("edit",String(form.get("id")));}
  redirect(`/admin/catalogo?${params}`);
}

export async function bulkCatalogAction(form:FormData){
 const {requirePermission}=await import("@/modules/identity/access"),{db}=await import("@/infrastructure/database"),{bulkCatalog}=await import("@/modules/catalog/bulk");let message="",failure="";try{const actor=await requirePermission("catalog.manage","catalog"),result=await bulkCatalog(db,actor,{operation:String(form.get("operation")),scope:String(form.get("scope")),ids:form.getAll("ids").map(String),q:String(form.get("q")??""),categoryId:String(form.get("categoryId")??""),brandId:String(form.get("brandId")??"")});message=`${result.changed} productos actualizados de ${result.matched} encontrados.`;}catch(e){failure=e instanceof Error&&!("code" in e)?e.message:"No se pudo aplicar la acción masiva.";}for(const path of ["/admin/catalogo","/catalogo","/producto"])revalidatePath(path,"layout");const params=new URLSearchParams({q:String(form.get("q")??"").slice(0,150),page:String(form.get("page")??1),...(failure?{error:failure}:{bulk:message})});redirect(`/admin/catalogo?${params}`);
}
