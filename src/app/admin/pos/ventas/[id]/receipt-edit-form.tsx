import { editReceiptAction } from "./receipt-edit-action";

export function ReceiptEditForm({ sale, error, saved }: {
  sale: { id: string; customerName: string; receiptCustomerPhone: string; receiptNote: string; receiptEditedAt: Date | null };
  error?: string;
  saved?: boolean;
}) {
  const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3";
  return <details id="editar-factura" className="no-print mb-6 rounded-xl border border-slate-200 bg-white p-5" open={error || saved ? true : undefined}>
    <summary className="cursor-pointer font-semibold text-teal-800">Editar datos de la factura</summary>
    <p className="mt-3 text-sm text-slate-600">Puedes corregir los datos impresos con la caja cerrada. Para cambiar productos, cantidades, precios o pagos, usa Corregir venta y selecciona una caja activa.</p>
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    {saved && <p role="status" className="mt-3 text-emerald-700">Datos de la factura guardados.</p>}
    <form action={editReceiptAction} className="mt-4 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="saleId" value={sale.id} />
      <input type="hidden" name="version" value={sale.receiptEditedAt?.toISOString() ?? ""} />
      <label>Nombre del cliente<input name="customerName" className={field} required maxLength={150} defaultValue={sale.customerName} /></label>
      <label>Teléfono del cliente<input name="receiptCustomerPhone" className={field} type="tel" maxLength={32} defaultValue={sale.receiptCustomerPhone} /></label>
      <label className="sm:col-span-2">Nota para el comprobante<textarea name="receiptNote" className={field} rows={2} maxLength={500} defaultValue={sale.receiptNote} /></label>
      <label className="sm:col-span-2">Motivo del cambio (solo auditoría)<input name="reason" className={field} required minLength={3} maxLength={200} /></label>
      <button className="justify-self-start rounded-lg bg-teal-700 px-5 py-3 font-bold text-white">Guardar datos de la factura</button>
    </form>
  </details>;
}
