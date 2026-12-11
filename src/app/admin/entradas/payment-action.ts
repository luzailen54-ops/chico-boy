"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { PosError } from "@/modules/pos/domain";
import { payGoodsReceiptBatch } from "@/modules/pos/operations";

export async function supplierPaymentAction(_state:{error:string},form: FormData) {
  try {
    const actor = await requirePermission("accounting.read", "accounting");
    await payGoodsReceiptBatch(db, actor, {...Object.fromEntries(form),paymentParts:JSON.parse(String(form.get("paymentParts")??"[]"))});
    revalidatePath("/admin/entradas");
    revalidatePath("/admin/contabilidad");
    revalidatePath("/admin/pos");
  } catch (error) {
    return {error:error instanceof PosError?error.message:"No se pudo registrar el pago. Revisa los importes y las cuentas."};
  }
  redirect("/admin/entradas?saved=1&pending=1#entradas-registradas");
}
