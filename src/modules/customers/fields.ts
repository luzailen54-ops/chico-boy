import {z} from "zod";

export const customerFields = z.object({
  name: z.string().trim().min(2).max(150),
  phone: z.string().trim().max(30),
  email: z.union([z.email(), z.literal("")]),
  documentType: z.enum(["CEDULA", "PASAPORTE", "OTRO"]),
  documentNumber: z.string().trim().max(60)
    .transform(value => value.replace(/[\s.-]/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{3,40}$/)),
  rnc: z.string().trim().max(30).transform(value => value.replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^(?:\d{9}|\d{11})?$/)),
});
