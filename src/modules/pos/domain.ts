import { z } from "zod";

export class PosError extends Error {}
export const LIMIT = 1_000_000_000_000;
// Integer arithmetic keeps totals independent of binary floating point.
export function units(value: unknown, digits = 2): number {
  const s = String(value ?? "").trim();
  if (!new RegExp(`^\\d{1,10}(?:[.,]\\d{1,${digits}})?$`).test(s)) throw new PosError("Usa importes positivos, sin separadores de miles.");
  const [whole, fraction = ""] = s.replace(",", ".").split(".");
  const n = Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0"));
  if (!Number.isSafeInteger(n) || n > LIMIT) throw new PosError("El importe supera el límite permitido.");
  return n;
}
export function amount(n: number, digits = 2): string {
  if (!Number.isSafeInteger(n) || Math.abs(n) > LIMIT) throw new PosError("El total supera el límite permitido.");
  return `${n < 0 ? "-" : ""}${Math.floor(Math.abs(n) / 10 ** digits)}.${String(Math.abs(n) % 10 ** digits).padStart(digits, "0")}`;
}
export function roundedDivide(n: bigint, d: bigint): number {
  if (d <= 0n || n < 0n) throw new PosError("No se pudo calcular el costo.");
  const value = Number((n + d / 2n) / d);
  if (!Number.isSafeInteger(value) || value > LIMIT) throw new PosError("El total supera el límite permitido.");
  return value;
}
export function extendedCost(cost: number, quantity: number) { return roundedDivide(BigInt(cost) * BigInt(quantity), 100n); }
export function averageCost(oldQuantity: number, oldCost: number, incoming: number, newCost: number) {
  if (oldQuantity < 0 || incoming <= 0) throw new PosError("Revisa las existencias antes de recibir mercancía.");
  return roundedDivide(BigInt(oldQuantity) * BigInt(oldCost) + BigInt(incoming) * BigInt(newCost), BigInt(oldQuantity + incoming));
}
export const itemSchema = z.object({ productId: z.uuid(), quantity: z.coerce.number().int().min(1).max(1_000_000), cost: z.string().optional(), priceMode:z.enum(["RETAIL","RETAIL2","WHOLESALE","MANUAL"]).default("RETAIL"),discountPercent:z.string().default("0"),discountType:z.enum(["PERCENT","AMOUNT"]).default("PERCENT"),discountAmount:z.string().default("0"),complimentary:z.literal(true).optional(),finalUnitPrice:z.string().optional(),manualPrice:z.string().nullable().optional(),pricing:z.object({retailPrice2:z.string().nullable().optional(),minMarkupPercent:z.string().nullable().optional(),wholesalePrice:z.string().nullable().optional(),maxRetailDiscountAmount:z.string().nullable().optional(),maxWholesaleDiscountAmount:z.string().nullable().optional(),maxRetailDiscount:z.string().nullable().optional(),maxWholesaleDiscount:z.string().nullable().optional(),allowManualPrice:z.boolean().optional()}).optional() });
const distinctItemsSchema = z.array(itemSchema).max(100).superRefine((items, ctx) => {
  if (new Set(items.map(i => i.productId)).size !== items.length) ctx.addIssue({ code: "custom", message: "No repitas productos; cambia la cantidad de su fila." });
});
export const itemsSchema = distinctItemsSchema.min(1);
const serviceAmountSchema=z.string().transform((value,ctx)=>{
  try{return amount(units(value));}
  catch{ctx.addIssue({code:"custom",message:"Usa un importe en pesos con hasta dos decimales."});return z.NEVER;}
}).optional();
export const SALE_SERVICES = [
  { field:"shippingAmount", label:"Mensajería", account:"4102" },
  { field:"repairAmount", label:"Reparación", account:"4103" },
] as const;

export function saleRevenue(total:number, services:{shippingAmount?:unknown;repairAmount?:unknown}) {
  const serviceLines=SALE_SERVICES.map(service=>({account:service.account,cents:units(services[service.field]??0)}));
  const merchandise=total-serviceLines.reduce((sum,line)=>sum+line.cents,0);
  if(merchandise<0)throw new PosError("Los servicios superan el total de la factura.");
  return [{account:"4101",cents:merchandise},...serviceLines].filter(line=>line.cents>0);
}
export const saleSchema = z.object({ correctionOfId:z.preprocess(v=>v===""?undefined:v,z.uuid().optional()),key: z.uuid(), sessionId: z.uuid(), customerName: z.string().trim().max(150), customerId:z.preprocess(v=>v===""?undefined:v,z.uuid().optional()),approvalId:z.preprocess(v=>v===""?undefined:v,z.uuid().optional()), discount: z.string(), payments:z.array(z.object({method:z.enum(["CASH","CARD","TRANSFER"]),amount:z.string(),bankId:z.preprocess(v=>v===""?undefined:v,z.uuid().optional()),reference:z.string().max(100).optional()})).min(1).max(10).optional(),paymentMethod: z.enum(["CASH", "CARD", "TRANSFER","MIXED"]), tendered: z.string(), items: distinctItemsSchema, shippingAmount:serviceAmountSchema, repairAmount:serviceAmountSchema }).refine(sale=>sale.items.length>0||Number(sale.shippingAmount)>0||Number(sale.repairAmount)>0,"Agrega al menos un producto o un servicio con importe.");
const supplierMethod = z.enum(["CASH", "CARD", "TRANSFER"]);
const supplierReference = z.string().trim().max(150).default("");
const supplierPayments = z.array(z.object({
  method:supplierMethod, amount:z.string(), reference:supplierReference,
  treasuryAccountId:z.preprocess(value=>value===""?undefined:value,z.uuid().optional()),
})).min(1).max(10);
export const receiptSchema = z.object({
  key: z.uuid(), locationId: z.string().min(1), supplier: z.string().trim().min(1).max(150),supplierId:z.uuid().optional(),
  reference: z.string().trim().min(1).max(150), items: itemsSchema,
  paymentTerms: z.enum(["CREDIT", "IMMEDIATE"]).default("CREDIT"),
  dueDate: z.preprocess(value => value === "" ? undefined : value, z.iso.date().optional()),
  supplierMethod: supplierMethod.optional(),
  supplierReference,
  treasuryAccountId: z.preprocess(value => value === "" ? undefined : value, z.uuid().optional()),
  paymentParts:supplierPayments.optional(),
});
export const supplierBatchSchema=z.object({key:z.uuid(),receiptId:z.uuid(),paymentParts:supplierPayments});
export const supplierPaymentSchema = z.object({
  key: z.uuid(), receiptId: z.uuid(), method: supplierMethod,
  amount: z.string(), reference: supplierReference,
  treasuryAccountId: z.preprocess(value => value === "" ? undefined : value, z.uuid().optional()),
  cashExceptionReason: z.string().trim().max(150).default(""),
});
export function dateRange(from?: string, to?: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const start = from || `${today.slice(0, 7)}-01`, end = to || today;
  for (const value of [start, end]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new PosError("Selecciona fechas válidas.");
  }
  if (start > end) throw new PosError("La fecha inicial debe ser anterior a la final.");
  return { from: start, to: end, gte: new Date(`${start}T00:00:00-04:00`), lt: new Date(new Date(`${end}T00:00:00-04:00`).getTime() + 86_400_000) };
}
export const ACCOUNTS: Record<string, string> = { "1101": "Cobros en efectivo", "1102": "Cobros por tarjeta / transferencia", "1201": "Inventario", "1130":"Cuentas por cobrar a clientes", "2101": "Mercancía recibida pendiente de pago", "2301":"Anticipos de clientes por apartados", "2130":"Saldos a favor de clientes", "3101": "Saldo inicial de inventario", "3102": "Ajustes de inventario por importación", "3103":"Saldos iniciales de tesorería", "5190":"Diferencias de arqueo", "4101": "Ventas netas de mercancía", "4102":"Ingresos por mensajería", "4103":"Ingresos por reparaciones", "5101": "Costo de ventas", "5102": "Redondeo de valoración", "5103": "Bajas y mercancía no recuperada al costo" };
export const money = (value: unknown) => new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" }).format(Number(value));
