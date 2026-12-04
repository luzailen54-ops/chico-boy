"use server";
import { requirePermission } from "@/modules/identity/access";
import { db } from "@/infrastructure/database";
import { z } from "zod";
import { revalidatePath } from "next/cache";
export async function updateOrder(form: FormData) {
  const actor = await requirePermission("orders.manage", "orders"); const data = z.object({ id: z.uuid(), status: z.enum(["REQUESTED","IN_PROGRESS","CLOSED","CANCELLED"]) }).parse(Object.fromEntries(form));
  await db.$transaction(async tx => { await tx.order.update({ where: { id: data.id }, data: { status: data.status } }); await tx.auditEvent.create({ data: { actorId: actor.id, action: "orders.status", entity: "Order", entityId: data.id, metadata: { status: data.status } } }); }); revalidatePath("/admin/pedidos");
}
