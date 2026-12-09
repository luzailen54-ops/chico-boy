"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { PosError } from "@/modules/pos/domain";
import { payGoodsReceipt } from "@/modules/pos/operations";

export async function supplierPaymentAction(form: FormData) {
  let result: URLSearchParams;
  try {
    const actor = await requirePermission("accounting.read", "accounting");
    await payGoodsReceipt(db, actor, Object.fromEntries(form));
    result = new URLSearchParams({saved:"1"});
    revalidatePath("/admin/entradas");
    revalidatePath("/admin/contabilidad");
    revalidatePath("/admin/pos");
  } catch (error) {
    result = new URLSearchParams({error:error instanceof PosError ? error.message : "No se pudo registrar el pago."});
  }
  redirect(`/admin/entradas?${result}`);
}
