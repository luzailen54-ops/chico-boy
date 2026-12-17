"use server";

import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {CUSTOMER_ARCHIVE_PERMISSION} from "@/modules/identity/policy";
import {z} from "zod";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";

const customerFields = z.object({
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

function refreshCustomers() {
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/pos");
}

export async function customerAction(form: FormData) {
  const actor = await requirePermission("customers.manage", "sales");
  const id = String(form.get("id") ?? "");
  const result = customerFields.safeParse(Object.fromEntries(form));
  let error = "";
  if (!result.success) {
    error = "Revisa el nombre, el correo y el documento. Si indicas RNC, debe tener 9 u 11 dígitos.";
  } else {
    const {email, rnc, ...fields} = result.data;
    const data = {...fields, email: email || null, rnc: rnc || null, wholesale: form.get("wholesale") === "on"};
    try {
      await db.$transaction(async tx => {
        const customer = id
          ? await tx.customer.update({where: {id}, data})
          : await tx.customer.create({data});
        await tx.auditEvent.create({data: {
          actorId: actor.id, action: "customer.save", entity: "Customer", entityId: customer.id,
          metadata: {wholesale: customer.wholesale, active: customer.active},
        }});
      });
    } catch (cause) {
      error = cause && typeof cause === "object" && "code" in cause && cause.code === "P2002"
        ? "Ya existe un cliente con ese documento. Busca el número también entre los archivados."
        : "No se pudo guardar el cliente.";
    }
  }
  if (error) {
    const query = new URLSearchParams({error});
    if (id) query.set("edit", id);
    redirect(`/admin/clientes?${query}`);
  }
  refreshCustomers();
  redirect("/admin/clientes?saved=1");
}

export async function setCustomerActive(form: FormData) {
  const actor = await requirePermission(CUSTOMER_ARCHIVE_PERMISSION, "sales");
  const id = z.uuid().parse(form.get("id"));
  const active = form.get("change") === "restore";
  await db.$transaction(async tx => {
    const changed = await tx.customer.updateMany({where: {id, active: !active}, data: {active}});
    if (changed.count) {
      await tx.auditEvent.create({data: {
        actorId: actor.id, action: active ? "customer.restore" : "customer.archive", entity: "Customer", entityId: id,
      }});
    }
  });
  refreshCustomers();
  redirect(active ? "/admin/clientes?restored=1" : "/admin/clientes?archived=1");
}
