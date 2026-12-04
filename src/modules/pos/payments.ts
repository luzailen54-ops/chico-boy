import {amount,PosError,units} from "./domain";
export type PaymentInput={method:"CASH"|"CARD"|"TRANSFER";amount:string;bankId?:string;reference?:string};
export function paymentPlan(total:number,inputs:PaymentInput[]){
 if(!inputs.length||inputs.length>10)throw new PosError("Agrega entre 1 y 10 formas de pago.");
 if(inputs.filter(p=>p.method==="CASH").length>1)throw new PosError("Utiliza una sola línea de efectivo.");
 const rows=inputs.map(p=>{const received=units(p.amount);if(received<=0)throw new PosError("Cada pago debe tener un importe mayor que cero.");if(p.method==="TRANSFER"&&!p.bankId)throw new PosError("Selecciona el banco de cada transferencia.");return {...p,received};});
 const nonCash=rows.filter(p=>p.method!=="CASH").reduce((n,p)=>n+p.received,0),cash=rows.find(p=>p.method==="CASH"),cashNeeded=total-nonCash;
 if(nonCash>total)throw new PosError("Las transferencias y tarjetas superan el total. No generan cambio en efectivo.");
 if(cash&&(cashNeeded<=0||cash.received<cashNeeded)||!cash&&nonCash!==total)throw new PosError("El pago es insuficiente o no cubre exactamente el total de la venta.");
 const change=cash?cash.received-cashNeeded:0,tendered=nonCash+(cash?.received??0);amount(tendered);
 return {paymentMethod:rows.length>1?"MIXED":rows[0].method,tendered,change,rows:rows.map(p=>({method:p.method,bankId:p.method==="TRANSFER"?p.bankId??null:null,reference:p.reference??"",amount:amount(p.method==="CASH"?cashNeeded:p.received),tendered:amount(p.received)}))};
}
