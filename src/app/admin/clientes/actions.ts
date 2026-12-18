"use server";

import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {CUSTOMER_DELETE_PERMISSION} from "@/modules/identity/policy";
import {z} from "zod";
import {customerFields} from "@/modules/customers/fields";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";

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
        ? "Ya existe un cliente con ese documento. Busca el número en el listado de clientes."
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

export async function deleteCustomer(form: FormData) {
  const actor = await requirePermission(CUSTOMER_DELETE_PERMISSION, "sales");
  const id = z.uuid().parse(form.get("id"));
  const query = new URLSearchParams();
  const search = String(form.get("q") ?? "").trim().slice(0, 150);
  if (search) query.set("q", search);
  let blocked = false;
  try {
    blocked = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${id} FOR UPDATE`;
      const document = await tx.commercialDocument.findFirst({where: {customerId: id}, select: {id: true}});
      if (document) return true;
      const deleted = await tx.customer.deleteMany({where: {id}});
      if (deleted.count === 0) return false;
      await tx.auditEvent.create({data: {
        actorId: actor.id, action: "customer.delete", entity: "Customer", entityId: id,
      }});
      return false;
    });
  } catch (error) {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2003") throw error;
    blocked = true;
  }
  if (blocked) {
    query.set("error", "No se puede eliminar este cliente porque tiene facturas, pedidos o documentos vinculados.");
    redirect(`/admin/clientes?${query}`);
  }
  refreshCustomers();
  query.set("deleted", "1");
  redirect(`/admin/clientes?${query}`);
}
