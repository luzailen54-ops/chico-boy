import { db } from "@/infrastructure/database";
import { CASH_OPENING_PERMISSION, type Principal } from "@/modules/identity/policy";
import { money } from "@/modules/pos/domain";
import { openAction, prepareOpeningAction } from "./actions";
import Link from "next/link";

const panel = "my-8 rounded-xl border border-slate-200 p-6";
const field = "mt-2 w-full rounded-lg border border-slate-300 bg-white p-3";
const button = "self-end rounded-lg bg-teal-700 p-3 font-bold text-white disabled:opacity-40";

async function OpeningFundsFields({canManage}: {canManage:boolean}) {
  const accounts=await db.treasuryAccount.findMany({where:{active:true,kind:{in:["VAULT","BANK"]}},orderBy:{name:"asc"}});
  return <>
    <label>Fondo inicial<input name="openingAmount" type="number" min="0" step="0.01" className={field} placeholder="Usar lo dejado al cierre"/></label>
    <label>Origen del dinero adicional<select name="treasuryAccountId" className={field} disabled={!accounts.length}>
      <option value="">{accounts.length?"Selecciona bóveda o banco":"Sin bóvedas ni bancos activos"}</option>
      {accounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
    </select></label>
    <p className="text-sm text-slate-600 md:col-span-full">
      Deja el monto en blanco para reutilizar lo que quedó en el cajón. Si cerraste en cero y vas a abrir con efectivo, selecciona una bóveda o banco de Tesorería con saldo suficiente.
      {!accounts.length&&(canManage?<> <Link href="/admin/contabilidad/tesoreria" className="font-semibold text-teal-700 underline">Crear cuenta en Tesorería</Link>.</>:<> Pide a un administrador que configure la cuenta en Tesorería.</>)}
    </p>
  </>;
}

export async function CashOpeningPanel({ actor, correct }: { actor: Principal; correct?: string }) {
  const prepared = await db.cashOpening.findUnique({
    where: { cashierId: actor.id },
    include: { register: { include: { branch: true } } },
  });
  if (prepared) {
    return <section className={panel}>
      <h2 className="text-xl font-bold">Confirmar apertura de caja</h2>
      <p className="mt-3">{prepared.register.branch.name} · {prepared.register.name}</p>
      <p>Fondo preparado: <strong>{money(prepared.openingAmount)}</strong></p>
      {prepared.reportedAmount !== null
        ? <p role="status" className="mt-4 text-amber-800">Reportaste {money(prepared.reportedAmount)}. Contacta a un encargado para revisar el fondo y preparar la apertura nuevamente.</p>
        : <form action={openAction} className="mt-5 flex flex-wrap items-end gap-4">
          <input type="hidden" name="correct" value={correct ?? ""} />
          <input type="hidden" name="revision" value={prepared.revision} />
          <label>Efectivo contado<input name="countedAmount" required type="number" min="0" step="0.01" className={field} /></label>
          <button className={button}>Confirmar fondo y abrir caja</button>
          <p className="basis-full text-sm text-slate-600">Cuenta el efectivo antes de confirmar. Si el importe difiere, quedará pendiente de revisión.</p>
        </form>}
    </section>;
  }
  if (!actor.permissions.includes(CASH_OPENING_PERMISSION)) {
    return <section className={panel}>
      <h2 className="text-xl font-bold">Apertura pendiente</h2>
      <p className="mt-3">Pide a un encargado que te asigne una caja y prepare el fondo. Actualiza esta página cuando te avise.</p>
    </section>;
  }
  const registers = await db.cashRegister.findMany({
    where: {
      active: true, pendingOpening: null, sessions: { none: { closedAt: null } },
      ...locationScope(actor),
    },
    include: { branch: true },
    orderBy: { name: "asc" },
  });
  return <section className={panel}>
    <h2 className="text-xl font-bold">Abrir mi caja</h2>
    {registers.length ? <form action={openAction} className="mt-5 grid gap-5 md:grid-cols-3">
      <input type="hidden" name="correct" value={correct ?? ""} />
      <label>Caja<select name="registerId" required className={field}>{registers.map(register => <option key={register.id} value={register.id}>{register.branch.name} · {register.name}</option>)}</select></label>
      <OpeningFundsFields canManage={actor.permissions.includes("accounting.read")}/>
      <button className={button}>Abrir caja</button>
    </form> : <p className="mt-3">No tienes cajas disponibles en tus ubicaciones.</p>}
  </section>;
}

function locationScope(actor: Principal) {
  return actor.permissions.includes("inventory.all") ? {} : { locationId: { in: actor.locationIds } };
}

export async function PrepareOpeningPanel({ actor }: { actor: Principal }) {
  if (!actor.permissions.includes(CASH_OPENING_PERMISSION)) return null;
  const scope = locationScope(actor);
  const [registers, cashiers, pending] = await Promise.all([
    db.cashRegister.findMany({
      where: { active: true, sessions: { none: { closedAt: null } }, ...scope },
      include: { branch: true },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({
      where: { active: true, roles: { some: { role: { key: "CASHIER" } } }, locations: { some: scope } },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
    db.cashOpening.findMany({
      where: { register: scope },
      include: { cashier: true, register: { include: { branch: true } } },
      orderBy: { cashier: { name: "asc" } },
    }),
  ]);
  return <section className={panel}>
    <h2 className="text-xl font-bold">Preparar apertura para un cajero</h2>
    <p className="mt-2 text-sm text-slate-600">Selecciona un cajero, su caja y el fondo. Para corregir una preparación, guarda el fondo revisado para el mismo cajero.</p>
    {registers.length && cashiers.length ? <form action={prepareOpeningAction} className="mt-5 grid gap-4 lg:grid-cols-4">
      <label>Cajero<select name="cashierId" required className={field} defaultValue=""><option value="" disabled>Seleccionar cajero</option>{cashiers.map(cashier => <option key={cashier.id} value={cashier.id}>{cashier.name} · {cashier.email}</option>)}</select></label>
      <label>Caja<select name="registerId" required className={field} defaultValue=""><option value="" disabled>Seleccionar caja</option>{registers.map(register => <option key={register.id} value={register.id}>{register.branch.name} · {register.name}</option>)}</select></label>
      <OpeningFundsFields canManage={actor.permissions.includes("accounting.read")}/>
      <button className={button}>Guardar preparación</button>
    </form> : <p className="mt-4">Necesitas una caja disponible y un cajero activo con ubicación asignada.</p>}
    {!!pending.length && <ul className="mt-5 divide-y">
      {pending.map(prepared => <li key={prepared.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><strong>{prepared.cashier.name}</strong> · {prepared.register.branch.name} · {prepared.register.name} · {money(prepared.openingAmount)}
          <p className={prepared.reportedAmount !== null ? "text-sm text-amber-800" : "text-sm text-slate-600"}>{prepared.reportedAmount !== null ? `Diferencia por revisar. Efectivo contado: ${money(prepared.reportedAmount)}` : "Pendiente de confirmación"}</p>
        </div>
        <form action={prepareOpeningAction}>
          <input type="hidden" name="cashierId" value={prepared.cashierId} />
          <input type="hidden" name="revision" value={prepared.revision} />
          <button name="operation" value="cancel" className="rounded-md border px-3 py-2">Retirar preparación</button>
        </form>
      </li>)}
    </ul>}
  </section>;
}
