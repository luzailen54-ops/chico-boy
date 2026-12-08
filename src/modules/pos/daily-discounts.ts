import type { Prisma, PrismaClient } from "@/generated/client-commercial/client";
import type { Principal } from "@/modules/identity/policy";
import { dateRange } from "./domain";

export function discountSalesWhere(actor: Principal, day: string): Prisma.PosSaleWhereInput {
  const range = dateRange(day, day);
  return {
    createdAt: { gte: range.gte, lt: range.lt },
    cancellation: null,
    ...(actor.permissions.includes("inventory.all") ? {} : { session: { register: { locationId: { in: actor.locationIds } } } }),
    ...(actor.permissions.includes("sales.read") || actor.permissions.includes("reports.read") ? {} : { createdById: actor.id }),
  };
}

export function dailyDiscountTotals(db: PrismaClient, sale: Prisma.PosSaleWhereInput) {
  return Promise.all([
    db.posSaleItem.aggregate({ where: { sale, lineDiscount: { gt: 0 } }, _sum: { lineDiscount: true }, _count: true }),
    db.posSale.count({ where: { ...sale, items: { some: { lineDiscount: { gt: 0 } } } } }),
  ]);
}
