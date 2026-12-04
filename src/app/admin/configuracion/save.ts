"use server";
import { z } from "zod";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
export async function saveSettings(form: FormData) {
  let error = false;
  try {
    const actor = await requirePermission("settings.manage");
    const data = z.object({ businessName: z.string().trim().min(2).max(120), whatsappNumber: z.string().regex(/^\d{8,15}$/).nullable(), contactEmail: z.email().nullable(), address: z.string().trim().max(500), showPrices: z.boolean() }).parse({ businessName: form.get("businessName"), whatsappNumber: form.get("whatsappNumber") || null, contactEmail: form.get("contactEmail") || null, address: form.get("address"), showPrices: form.get("showPrices") === "on" });
    await db.$transaction(async tx => { await tx.siteSettings.update({ where: { id: "main" }, data }); await tx.auditEvent.create({ data: { actorId: actor.id, action: "settings.update", entity: "SiteSettings", entityId: "main" } }); });
  } catch { error = true; }
  revalidatePath("/", "layout"); redirect(`/admin/configuracion?${error ? "error=1" : "saved=1"}`);
}
