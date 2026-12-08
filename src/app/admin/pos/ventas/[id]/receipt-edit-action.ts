"use server";

import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { PosError } from "@/modules/pos/domain";
import { editReceipt } from "@/modules/pos/receipt-edit";
import { AccessError } from "@/shared/errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

export async function editReceiptAction(form: FormData) {
  const saleId = z.uuid().safeParse(form.get("saleId"));
  if (!saleId.success) redirect("/admin/ventas");
  const path = `/admin/pos/ventas/${saleId.data}`;
  let error = "";
  try {
    const actor = await requirePermission("sales.cancel", "sales");
    await editReceipt(db, actor, Object.fromEntries(form));
  } catch (cause) {
    error = cause instanceof PosError || cause instanceof AccessError ? cause.message
      : cause instanceof z.ZodError ? "Revisa el nombre, el teléfono y el motivo del cambio."
      : "No se pudieron guardar los datos de la factura.";
  }
  revalidatePath(path);
  revalidatePath("/admin/ventas");
  redirect(error ? `${path}?editError=${encodeURIComponent(error)}#editar-factura` : `${path}?receiptSaved=1#editar-factura`);
}
