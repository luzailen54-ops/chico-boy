import "server-only";
import { db } from "@/infrastructure/database";
import { publicProductInclude, publicProductWhere, available } from "@/modules/catalog/service";
import { Prisma } from "@/generated/client-commercial/client";
import { z } from "zod";
export const cartSchema = z.array(z.object({ id: z.uuid(), quantity: z.number().int().min(1).max(99) })).min(1).max(100).refine(items => new Set(items.map(i => i.id)).size === items.length, "Productos repetidos");
export async function quoteCart(input: unknown) {
  const items = cartSchema.parse(input);
  const [settings, products, module] = await Promise.all([db.siteSettings.findUniqueOrThrow({ where: { id: "main" } }), db.product.findMany({ where: { ...publicProductWhere, id: { in: items.map(i => i.id) } }, include: publicProductInclude }), db.moduleSetting.findUnique({ where: { key: "orders" } })]);
  if(!module?.enabled) throw new Error("Los pedidos no están habilitados.");
  const lines = items.map(item => {
    const product = products.find(p => p.id === item.id); if(!product || available(product.balances) < item.quantity) throw new Error("Un producto no está disponible en la cantidad solicitada. Ajusta el carrito.");
    const price = product.promotionalPrice ?? product.price;
    return { id: product.id, sku: product.sku, name: product.name, quantity: item.quantity, price };
  });
  const total = lines.reduce((n,l) => n.add(l.price.mul(l.quantity)), new Prisma.Decimal(0));
  return { settings, lines, total };
}
export async function createOrder(input: unknown) {
  const data = z.object({ items: cartSchema, name: z.string().trim().min(2).max(100), phone: z.string().trim().regex(/^[+\d ()-]{8,25}$/), email: z.email().or(z.literal("")).optional(), notes: z.string().trim().max(1000).optional(), key: z.uuid() }).parse(input);
  const { settings, lines, total } = await quoteCart(data.items);
  const existing = await db.order.findUnique({ where: { idempotencyKey: data.key }, include: { items: true } });
  if(existing && (existing.contactName !== data.name || existing.contactPhone !== data.phone || existing.items.length !== lines.length || existing.items.some(i => !lines.some(l => l.id === i.productId && l.quantity === i.quantity)))) throw new Error("La solicitud anterior tiene otros datos. Recarga el carrito.");
  const order = existing ?? await db.order.create({ data: { idempotencyKey: data.key, contactName: data.name, contactPhone: data.phone, contactEmail: data.email || null, notes: data.notes || null, subtotal: total,
    items: { create: lines.map(l => ({ productId: l.id, sku: l.sku, name: l.name, quantity: l.quantity, unitPrice: l.price })) } }, include: { items: true } });
  // Requests deliberately do not create reservations, stock movements or payments.
  const message = [`Hola, quisiera coordinar el pedido #${order.number}.`, `Nombre: ${order.contactName}`, `Teléfono: ${order.contactPhone}`, ...order.items.map(l => `${l.quantity} × ${l.name} (${l.sku})${settings.showPrices ? ` — RD$ ${l.unitPrice.toFixed(2)} c/u` : ""}`), settings.showPrices ? `Subtotal: RD$ ${order.subtotal.toFixed(2)}` : "Solicito cotización.", order.notes ?? "", "Sujeto a confirmación de disponibilidad y entrega."].filter(Boolean).join("\n");
  return { number: order.number, whatsapp: settings.whatsappNumber ? `https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent(message)}` : null };
}
