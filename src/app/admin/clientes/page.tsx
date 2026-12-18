import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {CUSTOMER_DELETE_PERMISSION} from "@/modules/identity/policy";
import {customerAction, deleteCustomer} from "./actions";
import Link from "next/link";
import {ListNavigation, ListSearch} from "@/components/list-navigation";
import {pageNumber, pageWindow} from "@/shared/pagination";

const path = "/admin/clientes";
const field = "mt-2 block w-full rounded-lg border border-slate-300 p-3";

export default async function Customers({searchParams}: {
  searchParams: Promise<{edit?: string; error?: string; saved?: string; deleted?: string; q?: string; page?: string}>;
}) {
  const actor = await requirePermission("customers.manage", "sales");
  const canDelete = actor.permissions.includes(CUSTOMER_DELETE_PERMISSION);
  const q = await searchParams;
  const text = (q.q ?? "").trim().slice(0, 150);
  const search = {contains: text, mode: "insensitive" as const};
  const document = text.replace(/[\s.-]/g, "").toUpperCase();
  const where = text ? {OR: [
    {name: search}, {phone: search}, {email: search},
    ...(document ? [{documentNumber: {contains: document}}, {rnc: {contains: document}}] : []),
  ]} : {};
  const [total, edit] = await Promise.all([
    db.customer.count({where}),
    q.edit ? db.customer.findUnique({where: {id: q.edit}}) : null,
  ]);
  const window = pageWindow(total, pageNumber(q.page));
  const customers = await db.customer.findMany({
    where, orderBy: [{active: "desc"}, {name: "asc"}, {id: "asc"}], skip: window.skip, take: window.take,
  });
  const status = q.deleted ? "Cliente eliminado." : q.saved ? "Cliente guardado." : "";

  return <>
    <h1 className="text-3xl font-bold">Clientes</h1>
    {q.error && <p role="alert" className="mt-3 text-red-700">{q.error}</p>}
    {status && <p role="status" className="mt-3 text-teal-700">{status}</p>}
    <form key={edit?.id ?? "new"} action={customerAction} className="my-6 grid gap-4 rounded-xl border p-6 md:grid-cols-3">
      <h2 className="font-bold md:col-span-3">{edit ? "Editar cliente" : "Nuevo cliente"}</h2>
      <input type="hidden" name="id" value={edit?.id ?? ""}/>
      <label>Nombre<input name="name" className={field} required maxLength={150} defaultValue={edit?.name}/></label>
      <label>Teléfono<input name="phone" className={field} maxLength={30} defaultValue={edit?.phone}/></label>
      <label>Correo (opcional)<input name="email" type="email" className={field} defaultValue={edit?.email ?? ""}/></label>
      <label>Tipo de documento<select name="documentType" className={field} defaultValue={edit?.documentType ?? "CEDULA"}>
        <option value="CEDULA">Cédula</option>
        <option value="PASAPORTE">Pasaporte</option>
        <option value="OTRO">Otro documento</option>
      </select></label>
      <label>Número de documento<input name="documentNumber" className={field} required maxLength={60} defaultValue={edit?.documentNumber ?? ""}/></label>
      <label>RNC (opcional)<input name="rnc" className={field} inputMode="numeric" maxLength={30} defaultValue={edit?.rnc ?? ""}/></label>
      <label><input type="checkbox" name="wholesale" defaultChecked={edit?.wholesale ?? false}/> Cliente al por mayor</label>
      <button className="rounded-lg bg-teal-700 p-3 font-semibold text-white">Guardar cliente</button>
      {edit && <Link href={path}>Cancelar edición</Link>}
    </form>
    <ListSearch query={q.q} placeholder="Nombre, documento, RNC, teléfono o correo"/>
    <div className="overflow-x-auto"><table className="w-full text-left">
      <thead><tr><th>Cliente</th><th>Documento</th><th>Teléfono</th><th>Tipo</th><th>Estado</th><th>Acciones</th></tr></thead>
      <tbody>{customers.map(customer => <tr key={customer.id} className="border-b">
        <td className="p-3">{customer.name}</td>
        <td>{customer.documentNumber ?? "Pendiente"}</td>
        <td>{customer.phone}</td>
        <td>{customer.wholesale ? "Mayorista" : "General"}</td>
        <td>{customer.active ? "Activo" : "Inactivo"}</td>
        <td className="p-3">
          <Link className="text-teal-700" href={`${path}?edit=${customer.id}`}>Editar</Link>
          {canDelete && <details className="mt-2">
            <summary className="w-fit cursor-pointer rounded-md border border-red-200 px-3 py-1.5 font-medium text-red-700 hover:bg-red-50">Eliminar</summary>
            <form action={deleteCustomer} className="my-2 rounded-lg border border-red-200 bg-red-50 p-3">
              <input type="hidden" name="id" value={customer.id}/>
              <input type="hidden" name="q" value={text}/>
              <p className="mb-2 text-sm">¿Eliminar a <strong>{customer.name}</strong> definitivamente?</p>
              <button className="rounded-md bg-red-700 px-3 py-2 font-medium text-white">
                Confirmar eliminación
              </button>
            </form>
          </details>}
        </td>
      </tr>)}</tbody>
    </table></div>
    <ListNavigation path={path} query={q} {...window} total={total} label="clientes"/>
  </>;
}
