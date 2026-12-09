import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { amount, money, PosError } from "@/modules/pos/domain";
import { confirmBankDeposit, createTreasuryAccount, expenseCategories, recordTreasuryExpense, transferTreasury, treasuryBalance, treasuryKinds } from "@/modules/pos/treasury";

async function save(form: FormData) {
  "use server";
  const actor = await requirePermission("accounting.read", "accounting");
  let message = "";
  try {
    if (form.get("operation") === "create") await createTreasuryAccount(db, actor, Object.fromEntries(form));
    else if(form.get("operation")==="deposit")await confirmBankDeposit(db,actor,Object.fromEntries(form));
    else if(form.get("operation")==="expense")await recordTreasuryExpense(db,actor,Object.fromEntries(form));
    else await transferTreasury(db, actor, Object.fromEntries(form));
  } catch (error) {
    message = error instanceof PosError ? error.message : "No se pudo guardar la operación. Revisa los datos.";
  }
  redirect(`/admin/contabilidad/tesoreria?${new URLSearchParams(message ? {error:message} : {saved:"1"})}`);
}

export default async function TreasuryPage({searchParams}: {searchParams: Promise<{error?:string;saved?:string}>}) {
  await requirePermission("accounting.read", "accounting");
  const query = await searchParams;
  const accounts = await db.treasuryAccount.findMany({where:{active:true},orderBy:{name:"asc"}});
  const balances = await Promise.all(accounts.map(account => treasuryBalance(db, account.id)));
  const [pendingDeposits,confirmedDeposits,expenses]=await Promise.all([
    db.cashBankDeposit.findMany({where:{confirmedAt:null},include:{bank:true,session:{include:{register:true}}},orderBy:{createdAt:"asc"}}),
    db.cashBankDeposit.findMany({where:{confirmedAt:{not:null}},include:{bank:true,session:{include:{register:true}}},orderBy:{confirmedAt:"desc"},take:20}),
    db.treasuryExpense.findMany({include:{account:true},orderBy:[{expenseDate:"desc"},{createdAt:"desc"}],take:20}),
  ]);
  const usable=accounts.filter(account=>account.kind!=="IN_TRANSIT");
  const entries = await db.journalEntry.findMany({
    where:{lines:{some:{account:{startsWith:"tesoreria:"}}}},
    orderBy:[{createdAt:"desc"},{id:"desc"}],include:{lines:true},take:20,
  });
  const names = new Map(accounts.map(account => [`tesoreria:${account.id}`,account.name]));
  const field = "mt-1 block w-full rounded-lg border border-slate-300 p-2";
  const button = "rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white";
  return <>
    <Link href="/admin/contabilidad" className="text-teal-700">Volver al diario</Link>
    <h1 className="my-4 text-3xl font-bold">Tesorería</h1>
    {query.error && <p role="alert" className="my-3 text-red-700">{query.error}</p>}
    {query.saved && <p role="status" className="my-3 text-emerald-700">Operación registrada.</p>}
    <div className="my-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {accounts.map((account,index) => <article key={account.id} className="rounded-xl border p-4">
        <div>{account.name}</div>
        <div className="text-sm text-slate-600">{treasuryKinds[account.kind as keyof typeof treasuryKinds]}</div>
        <strong className="mt-2 block text-xl">{money(amount(balances[index]))}</strong>
      </article>)}
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <form action={save} className="space-y-3 rounded-xl border p-5">
        <h2 className="text-lg font-bold">Nueva cuenta</h2>
        <p className="text-sm text-slate-600">Las cuentas de tipo Banco también aparecen al cobrar una transferencia.</p>
        <input type="hidden" name="operation" value="create"/>
        <label>Nombre<input name="name" className={field} minLength={2} maxLength={80} required/></label>
        <label>Tipo<select name="kind" className={field}>
          {Object.entries(treasuryKinds).map(([kind,label]) => <option key={kind} value={kind}>{label}</option>)}
        </select></label>
        <label>Saldo inicial verificado<input name="opening" type="number" min="0" step="0.01" defaultValue="0" className={field} required/></label>
        <label>Límite por pago de caja chica (opcional)<input name="pettyLimit" type="number" min="0.01" step="0.01" className={field}/></label>
        <button className={button}>Crear cuenta</button>
      </form>
      {usable.length>=2&&<form action={save} className="space-y-3 rounded-xl border p-5">
        <h2 className="text-lg font-bold">Trasladar fondos</h2>
        <input type="hidden" name="operation" value="transfer"/>
        <input type="hidden" name="key" value={randomUUID()}/>
        <label>Desde<select name="from" className={field} required>
          <option value="">Selecciona la cuenta de origen</option>
          {usable.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
        </select></label>
        <label>Hacia<select name="to" className={field} required>
          <option value="">Selecciona la cuenta de destino</option>
          {usable.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
        </select></label>
        <label>Monto<input name="amount" type="number" min="0.01" step="0.01" required className={field}/></label>
        <label>Referencia o motivo<input name="reference" required minLength={3} maxLength={120} className={field}/></label>
        <button className={button}>Registrar traslado</button>
      </form>}
    </div>
    <section className="my-6 space-y-3">
      <h2 className="text-xl font-bold">Depósitos por cierre</h2>
      {!pendingDeposits.length&&<p>No hay depósitos por confirmar.</p>}
      {pendingDeposits.map(deposit=><form key={deposit.sessionId} action={save} className="space-y-2 rounded-xl border p-4">
        <input type="hidden" name="operation" value="deposit"/>
        <input type="hidden" name="sessionId" value={deposit.sessionId}/>
        <strong>{money(deposit.amount)} · {deposit.bank.name}</strong>
        <p>{deposit.session.register.name} · {deposit.createdAt.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo"})} · Responsable: {deposit.responsible}</p>
        <label>Referencia bancaria<input name="reference" className={field} minLength={3} maxLength={120} required/></label>
        <button className={button}>Confirmar depósito</button>
      </form>)}
      {confirmedDeposits.length>0&&<details className="rounded-xl border p-4"><summary>Últimos depósitos confirmados</summary>
        <ul className="mt-3 space-y-2">{confirmedDeposits.map(deposit=><li key={deposit.sessionId}>
          {deposit.bank.name} · {money(deposit.amount)} · {deposit.session.register.name} · {deposit.confirmedAt?.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo"})} · Ref. {deposit.reference}
        </li>)}</ul>
      </details>}
    </section>
    {usable.length>0&&<form action={save} className="my-6 grid gap-3 rounded-xl border p-5 md:grid-cols-2">
      <h2 className="text-xl font-bold md:col-span-2">Registrar gasto de empresa</h2>
      <input type="hidden" name="operation" value="expense"/>
      <input type="hidden" name="key" value={randomUUID()}/>
      <label>Fecha<input name="expenseDate" type="date" required className={field} defaultValue={new Date().toLocaleDateString("sv-SE",{timeZone:"America/Santo_Domingo"})}/></label>
      <label>Categoría<select name="category" className={field}>{Object.entries(expenseCategories).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>Concepto<input name="description" minLength={3} maxLength={150} required className={field}/></label>
      <label>Cuenta de origen<select name="accountId" className={field} required><option value="">Selecciona la cuenta</option>
        {usable.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
      </select></label>
      <label>Monto<input name="amount" type="number" min="0.01" step="0.01" required className={field}/></label>
      <label>Referencia o número de comprobante<input name="reference" maxLength={120} className={field}/></label>
      <button className={button}>Guardar gasto</button>
    </form>}
    {expenses.length>0&&<details className="my-6 rounded-xl border p-4"><summary>Últimos gastos registrados</summary>
      <ul className="mt-3 space-y-2">{expenses.map(expense=><li key={expense.id}>
        {expense.expenseDate.toLocaleDateString("es-DO",{timeZone:"UTC"})} · {expense.description} · {expense.account.name} · {money(expense.amount)}{expense.reference&&` · Ref. ${expense.reference}`}
      </li>)}</ul>
    </details>}
    <h2 className="my-5 text-xl font-bold">Últimos movimientos</h2>
    <ul className="space-y-2">{entries.map(entry=><li key={entry.id} className="rounded-lg border p-3">
      <strong>{entry.description}</strong>
      {entry.lines.filter(line=>names.has(line.account)).map(line=><div key={line.id}>
        {names.get(line.account)} · {Number(line.debit)>0?`Entrada ${money(line.debit)}`:`Salida ${money(line.credit)}`}
      </div>)}
    </li>)}</ul>
  </>;
}
