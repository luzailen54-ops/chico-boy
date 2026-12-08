import { z } from "zod";
import type { PrismaClient } from "@/generated/client-commercial/client";
import { assertAccess, INVOICE_MANAGER_ROLES, type Principal } from "@/modules/identity/policy";
import { PosError } from "./domain";

export const receiptEditSchema = z.object({
  saleId: z.uuid(),
  version: z.union([z.literal(""), z.iso.datetime()]),
  customerName: z.string().trim().min(1).max(150),
  receiptCustomerPhone: z.string().trim().max(32).refine(value =>
    !value || /^[+0-9(). xX-]+$/.test(value) && value.replace(/\D/g, "").length >= 7
  ),
  receiptNote: z.string().trim().max(500),
  reason: z.string().trim().min(3).max(200),
});

export async function editReceipt(db: PrismaClient, actor: Principal, input: unknown) {
  const { saleId, version, reason, ...changes } = receiptEditSchema.parse(input);
  await db.$transaction(async tx => {
    const sales = await tx.moduleSetting.findUnique({ where: { key: "sales" } });
    assertAccess(actor, "sales.cancel", { moduleEnabled: sales?.enabled ?? false });
    if (!await tx.userRole.count({ where: {
      userId: actor.id, user: { active: true }, role: { key: { in: INVOICE_MANAGER_ROLES } },
    } })) throw new PosError("Solo un administrador o supervisor puede editar la factura.");

    await tx.$queryRaw`SELECT "id" FROM "PosSale" WHERE "id" = ${saleId} FOR UPDATE`;
    const sale = await tx.posSale.findUnique({ where: { id: saleId }, include: {
      cancellation: { select: { id: true } },
      session: { select: { register: { select: { locationId: true } } } },
    } });
    if (!sale) throw new PosError("Factura no encontrada.");
    assertAccess(actor, "sales.cancel", { locationId: sale.session.register.locationId });
    if (sale.cancellation) throw new PosError("La factura ya fue anulada o sustituida.");
    if ((sale.receiptEditedAt?.toISOString() ?? "") !== version) {
      throw new PosError("La factura cambió. Revisa los datos actuales antes de guardar.");
    }

    const previous = {
      customerName: sale.customerName,
      receiptCustomerPhone: sale.receiptCustomerPhone,
      receiptNote: sale.receiptNote,
    };
    if (previous.customerName === changes.customerName
      && previous.receiptCustomerPhone === changes.receiptCustomerPhone
      && previous.receiptNote === changes.receiptNote) return;

    const receiptEditedAt = new Date(Math.max(Date.now(), (sale.receiptEditedAt?.getTime() ?? 0) + 1));
    await tx.posSale.update({ where: { id: saleId }, data: { ...changes, receiptEditedAt } });
    await tx.auditEvent.create({ data: {
      actorId: actor.id, action: "sale.receipt.edit", entity: "PosSale", entityId: saleId,
      metadata: { number: sale.number, reason, previous, changes },
    } });
  });
}
