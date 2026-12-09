import {db} from "@/infrastructure/database";
import {amount,money,units} from "@/modules/pos/domain";

export async function CreditDisposition({saleId,correction=false}:{saleId:string;correction?:boolean}) {
  const sale=await db.posSale.findUniqueOrThrow({where:{id:saleId},select:{creditCarriedAmount:true}});
  const paid=await db.creditCollection.aggregate({where:{saleId},_sum:{amount:true}});
  const collected=units(sale.creditCarriedAmount)+units(paid._sum.amount??0);
  if(!collected)return null;
  const accounts=await db.treasuryAccount.findMany({
    where:{active:true,kind:{in:["BANK","VAULT","PETTY"]}},
    orderBy:{name:"asc"},select:{id:true,name:true},
  });
  const field="mt-2 block w-full rounded-lg border p-2";
  return <fieldset className="my-4 grid gap-3 rounded-lg border p-4 md:grid-cols-2">
    <legend className="px-2 font-semibold">Abonos registrados {money(amount(collected))}</legend>
    <p className="text-sm md:col-span-2">{correction
      ?"Los abonos se aplican al nuevo importe. Si sobra dinero, elige cómo tratar el excedente."
      :"Elige qué hacer con los abonos al anular esta factura."}</p>
    <label>Tratamiento<select name="creditDisposition" required={!correction} className={field}>
      <option value="">Selecciona una opción</option>
      <option value="REFUND">Registrar devolución</option>
      <option value="CUSTOMER_CREDIT">Dejar saldo a favor del cliente</option>
    </select></label>
    <label>Cuenta de origen si devuelves dinero<select name="creditTreasuryAccountId" className={field}>
      <option value="">Selecciona banco, bóveda o caja chica</option>
      {accounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
    </select></label>
    <label>Referencia de la devolución<input name="creditReference" maxLength={120} className={field}/></label>
  </fieldset>;
}
