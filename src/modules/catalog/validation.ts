import {markupSchema} from "@/modules/pos/price-floor";
import { z } from "zod";
import {percentSchema,moneySchema} from "@/modules/pos/pricing";
export const classificationSchema = z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(100), slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120), active: z.boolean() });
const productFields = z.object({
  id: z.string().optional(), sku: z.string().trim().toUpperCase().min(1).max(60),
  name: z.string().trim().min(2).max(160), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(180),
  brandId: z.string().min(1), categoryId: z.string().min(1),
  price: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
  retailPrice2:moneySchema.nullable().optional(),minMarkupPercent:markupSchema.nullable().optional(),
  maxRetailDiscountAmount:moneySchema.nullable().optional(),maxWholesaleDiscountAmount:moneySchema.nullable().optional(),wholesalePrice:z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/).nullable().optional(),maxRetailDiscount:percentSchema.nullable().optional(),maxWholesaleDiscount:percentSchema.nullable().optional(),allowManualPrice:z.boolean().optional(),
  promotionalPrice: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).nullable(),
  shortDescription: z.string().trim().max(300), description: z.string().trim().max(10000),
  active: z.boolean(), visible: z.boolean(), featured: z.boolean(),
});
const validPromotion=(v:{promotionalPrice:string|null;price:string})=>v.promotionalPrice===null||Number(v.promotionalPrice)<=Number(v.price);
const promotionMessage={message:"El precio promocional no puede superar el regular."};
export const productSchema=productFields.refine(validPromotion,promotionMessage);
export const productFormSchema=productFields.omit({slug:true}).extend({
  purchaseCost:z.string().trim().regex(/^\d{1,10}(\.\d{1,4})?$/,"Indica un costo unitario válido con hasta cuatro decimales.").nullable().optional(),
}).refine(validPromotion,promotionMessage);
