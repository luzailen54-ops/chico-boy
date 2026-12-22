"use client";
import {COST_READ} from "@/modules/identity/module-access";
import { startTransition, useActionState, useRef, useState, useEffect } from "react";
import { AdminIcon } from "@/components/admin-icon";
import {SearchSelect} from "@/components/search-select";
import {requestApprovalAction,approvalStatusAction,approveAtRegisterAction,discardTicketApprovalAction} from "../autorizaciones/actions";
import {ReceiptCostHistory} from "../entradas/cost-history";
import {SupplierPaymentFields, type TreasuryChoice} from "../entradas/payment-fields";
import {ApprovalDialog} from "./approval-dialog";
import type {PriceChanges} from "@/modules/pos/approvals";
import {SALE_SERVICES,units} from "@/modules/pos/domain";
type Product={active?:boolean;id:string;sku:string;name:string;price:string;purchaseCost?:string;regularPrice?:string;hasCost?:boolean;retailPrice2?:string|null;minimumPrice?:string|null;available?:number;category?:string;image?:string;wholesalePrice?:string|null;maxRetailDiscount?:string|null;maxWholesaleDiscount?:string|null;maxRetailDiscountAmount?:string|null;maxWholesaleDiscountAmount?:string|null;allowManualPrice?:boolean};
export type Row={productId:string;quantity:number;cost:string;priceMode:"RETAIL"|"RETAIL2"|"WHOLESALE"|"MANUAL";discountPercent:string;discountType:"PERCENT"|"AMOUNT";discountAmount:string;manualPrice:string;finalUnitPrice?:string;complimentary?:true;pricing?:{retailPrice2?:string;minMarkupPercent?:string;maxRetailDiscountAmount?:string;maxWholesaleDiscountAmount?:string;wholesalePrice?:string;maxRetailDiscount?:string;maxWholesaleDiscount?:string;allowManualPrice?:boolean}};
const currency=(cents:number)=>new Intl.NumberFormat("es-DO",{style:"currency",currency:"DOP"}).format(cents/100);
function Submit({receipt,total,disabled,correction,pending}:{receipt:boolean;total:number;disabled:boolean;correction?:boolean;pending:boolean}){return <button type="submit" disabled={pending||disabled} className="checkout-button"><AdminIcon name={pending?"clock":receipt?"truck":"check"}/><span>{pending?"Registrando…":receipt?"Confirmar entrada":correction?"Guardar corrección":"Cobrar venta"}</span><strong>{currency(total)}</strong></button>;}
export function ItemForm({products:initialProducts,action,receipt=false,sessionId,referenceKey,initialRows=[],initialCustomerId="",initialCustomerName="",correctionId,correctionTotal,originalPayment,initialShipping,initialRepair,correctionFields,returnQuantities={},returnMinimumPrices={},locations=[],initialSupplier,treasuryAccounts=[],customers=[],permissions=[],locationId:initialLocationId=""}:{products:Product[];initialRows?:Row[];initialCustomerId?:string;initialCustomerName?:string;correctionId?:string;correctionTotal?:string;originalPayment?:string;initialShipping?:string;initialRepair?:string;correctionFields?:React.ReactNode;returnQuantities?:Record<string,number>;returnMinimumPrices?:Record<string,string>;action:(form:FormData)=>Promise<void|{error:string}>;receipt?:boolean;sessionId?:string;referenceKey:string;locations?:{id:string;name:string}[];initialSupplier?:{id:string;name:string};treasuryAccounts?:TreasuryChoice[];customers?:{id:string;name:string;wholesale:boolean}[];permissions?:string[];locationId?:string}){
 const [checkout,submitCheckout,pending]=useActionState(async (_:{error:string},form:FormData)=>await action(form)??{error:""},{error:""});
 const adjusted=(p:Product):Product=>({...p,available:(p.available??0)+(returnQuantities[p.id]??0),minimumPrice:returnMinimumPrices[p.id]??p.minimumPrice});
 const [products,setProducts]=useState(initialProducts.map(adjusted)),[pageProducts,setPageProducts]=useState(initialProducts.map(adjusted)),[productPage,setProductPage]=useState(1),[productPages,setProductPages]=useState(1),[productTotal,setProductTotal]=useState(initialProducts.length),[loadingProducts,setLoadingProducts]=useState(false),[searchError,setSearchError]=useState(""),[locationId,setLocationId]=useState(initialLocationId||locations[0]?.id||""),[customerChoices,setCustomerChoices]=useState(customers);
 const [mixedPayments,setMixedPayments]=useState<{id:string;method:"CASH"|"CARD"|"TRANSFER";amount:string;bankId:string;reference:string}[]>([{id:"cash",method:"CASH",amount:"",bankId:"",reference:""},{id:"transfer",method:"TRANSFER",amount:"",bankId:"",reference:""}]),[transferBank,setTransferBank]=useState(""),[transferReference,setTransferReference]=useState("");
 const [supplier,setSupplier]=useState(initialSupplier?.name??"");
 const [rows,setRows]=useState<Row[]>(initialRows),[search,setSearch]=useState(""),[category,setCategory]=useState(""),[payment,setPayment]=useState(originalPayment??"CASH"),[tendered,setTendered]=useState("");
 const [changePayment,setChangePayment]=useState(false);
 const [services,setServices]=useState<Record<(typeof SALE_SERVICES)[number]["field"],string|null>>({shippingAmount:initialShipping??null,repairAmount:initialRepair??null});
 const [customerId,setCustomerId]=useState(initialCustomerId),[customerName,setCustomerName]=useState(initialCustomerName);
 const [approval,setApproval]=useState<{id:string;status:string;signature:string;adjustments:PriceChanges}|null>(null);
 const [approvalMessage,setApprovalMessage]=useState(""),[busy,setBusy]=useState(false),[approvalOpen,setApprovalOpen]=useState(false);
 const selectedCustomer=customerChoices.find(c=>c.id===customerId),resolvedName=selectedCustomer?.name??customerName;
 const ticketSignature=(items:Row[])=>JSON.stringify({rows:items,customerId,customerName:resolvedName,services});
 const signature=ticketSignature(rows);
 const currentApproval=approval?.signature===signature?approval:null;
 const approvalId=currentApproval?.id, approvalStatus=currentApproval?.status;
 const approved=approvalStatus==="APPROVED";

 function updateRow(id:string,patch:Partial<Row>){setRows(current=>current.map(r=>r.productId===id?{...r,...patch}:r));}
 async function requestApproval(recipient:string,reason:string,password?:string){
  setBusy(true);setApprovalMessage("");
  try{
   const result=await requestApprovalAction({key:referenceKey,sessionId,correctionOfId:correctionId,customerId:customerId||undefined,customerName:resolvedName,discount:"0",paymentMethod:payment==="CREDIT"?"CASH":payment,tendered:tendered||"0",items:rows,...Object.fromEntries(SALE_SERVICES.flatMap(({field})=>services[field]===null?[]:[[field,services[field]]]))},reason,recipient);
   if(!result.id){setApprovalMessage(result.error);return;}
   setApproval({id:result.id,status:result.status,signature,adjustments:[]});
   if(password!==undefined){
    const local=await approveAtRegisterAction(result.id,password);
    if(local.error){setApprovalMessage(local.error+" La solicitud sigue pendiente.");return;}
    setApproval({id:result.id,status:"APPROVED",signature,adjustments:[]});
   }
   setApprovalOpen(false);
  }catch{setApprovalMessage("No se pudo conectar. Intenta nuevamente.");}
  finally{setBusy(false);}
 }
 useEffect(()=>{
  if(!approvalId||!["PENDING","APPROVED","ADJUSTED"].includes(approvalStatus??""))return;
  let active=true,polling=false;
  const check=async()=>{
   if(document.hidden||polling)return;
   polling=true;
   try{
    const result=await approvalStatusAction(approvalId);
    if(active)setApproval(previous=>previous?.id===approvalId&&previous.signature===signature?{
     ...previous,status:previous.status==="APPROVED"&&result.status==="ADJUSTED"?"APPROVED":result.status,adjustments:result.adjustments,
    }:previous);
   }catch{}finally{polling=false;}
  };
  const timer=setInterval(()=>{void check();},5000);
  void check();
  return ()=>{active=false;clearInterval(timer);};
 },[approvalId,approvalStatus,signature]);
 function acceptAdjustment(){
  if(currentApproval?.status!=="ADJUSTED")return;
  const prices=new Map(currentApproval.adjustments.map(({productId,price})=>[productId,price]));
  const updated=rows.map(row=>{
   const price=prices.get(row.productId);
   if(price===undefined)return row;
   return row.priceMode==="MANUAL"
    ? {...row,manualPrice:price,discountPercent:"0",discountAmount:"0",finalUnitPrice:undefined}
    : {...row,complimentary:undefined,finalUnitPrice:price,discountType:"AMOUNT" as const,discountPercent:"0",discountAmount:"0"};
  });
  setRows(updated);
  setApproval({...currentApproval,status:"APPROVED",signature:ticketSignature(updated)});
 }
 useEffect(()=>{const controller=new AbortController();const timer=setTimeout(async()=>{setLoadingProducts(true);setSearchError("");try{const params=new URLSearchParams({type:"products",q:search,page:String(productPage),category,receipt:receipt?"1":"0",locationId});const res=await fetch("/api/admin/seleccion?"+params,{signal:controller.signal});if(!res.ok)throw Error();const data=await res.json();data.items=data.items.map(adjusted);setPageProducts(data.items);setProductPages(data.pages);setProductTotal(data.total);if(data.page!==productPage)setProductPage(data.page);setProducts(current=>[...new Map([...current,...data.items].map((p:Product)=>[p.id,p])).values()]);}catch{if(!controller.signal.aborted)setSearchError("No se pudo buscar productos. Intenta nuevamente.");}finally{if(!controller.signal.aborted)setLoadingProducts(false);}},200);return()=>{clearTimeout(timer);controller.abort();};},[search,productPage,category,receipt,locationId]);
 async function scanCode(){const params=new URLSearchParams({type:"products",q:search.trim(),exact:"1",receipt:receipt?"1":"0",locationId});try{const res=await fetch("/api/admin/seleccion?"+params);if(!res.ok)throw Error();const data=await res.json();const p:Product|undefined=data.items.map(adjusted).find((p:Product)=>p.sku.toUpperCase()===search.trim().toUpperCase());if(p){setProducts(current=>[...new Map([...current,p].map(p=>[p.id,p])).values()]);add(p);setSearch("");setProductPage(1);}else setSearchError("No se encontró ese código.");}catch{setSearchError("No se pudo consultar el código.");}}
 const searchInput=useRef<HTMLInputElement>(null);
 const ticketLines=useRef<HTMLDivElement>(null);
 const categories=[...new Set(pageProducts.map(p=>p.category).filter((v):v is string=>Boolean(v)))].sort((a,b)=>a.localeCompare(b));
 const filtered=pageProducts.filter(p=>(!category||p.category===category)&&`${p.sku} ${p.name}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
 const selected=filtered;
 const basePrice=(r:Row)=>{const p=products.find(p=>p.id===r.productId);return receipt?r.cost:r.priceMode==="MANUAL"?r.manualPrice||"0":r.manualPrice!==""?r.manualPrice:r.priceMode==="WHOLESALE"?p?.wholesalePrice??"0":r.priceMode==="RETAIL2"?p?.retailPrice2??"0":p?.price??"0";};
 const tariffCents=(r:Row)=>r.complimentary?Math.round(Number(products.find(p=>p.id===r.productId)?.regularPrice??basePrice(r))*100):Math.round(Number(basePrice(r))*100);
 const baseAmount=(r:Row)=>receipt?Math.round(Math.round(Number(r.cost)*10000)*r.quantity/100):Math.max(tariffCents(r),r.finalUnitPrice===undefined?0:Math.round(Number(r.finalUnitPrice)*100))*r.quantity;
 const lineDiscount=(r:Row)=>receipt?0:r.complimentary?baseAmount(r):r.finalUnitPrice!==undefined?Math.max(0,tariffCents(r)-Math.round(Number(r.finalUnitPrice)*100))*r.quantity:r.discountType==="AMOUNT"?Math.round(Number(r.discountAmount||0)*100)*r.quantity:Math.floor(baseAmount(r)*Math.round(Number(r.discountPercent||0)*100)/10000);
 const lineAmount=(r:Row)=>baseAmount(r)-lineDiscount(r);
 const serviceAmounts=SALE_SERVICES.map(({field})=>{
  if(receipt||services[field]===null)return 0;
  try{return units(services[field]);}catch{return NaN;}
 });
 const invalidServices=serviceAmounts.some(value=>!Number.isFinite(value));
 const servicesTotal=serviceAmounts.reduce((sum,value)=>sum+(Number.isFinite(value)?value:0),0);
 const subtotal=rows.reduce((sum,r)=>sum+baseAmount(r),0),discountCents=rows.reduce((sum,r)=>sum+lineDiscount(r),0),total=Math.max(0,subtotal-discountCents+servicesTotal);
 const keepCash=!!correctionId&&originalPayment==="CASH"&&!changePayment;
 const cashCents=keepCash?total:Math.round(Number(tendered||0)*100),change=Math.max(0,cashCents-total);
 const paymentRows=payment==="MIXED"?mixedPayments:payment==="TRANSFER"?[{method:"TRANSFER" as const,amount:(total/100).toFixed(2),bankId:transferBank,reference:transferReference}]:undefined;
 const mixedNonCash=mixedPayments.filter(p=>p.method!=="CASH").reduce((n,p)=>n+Math.round(Number(p.amount||0)*100),0),mixedCash=mixedPayments.filter(p=>p.method==="CASH").reduce((n,p)=>n+Math.round(Number(p.amount||0)*100),0),mixedChange=Math.max(0,mixedCash+mixedNonCash-total),mixedInvalid=payment==="MIXED"&&(mixedPayments.some(p=>!p.amount||Number(p.amount)<=0||p.method==="TRANSFER"&&!p.bankId)||mixedPayments.filter(p=>p.method==="CASH").length>1||mixedNonCash>total||mixedCash+mixedNonCash<total||mixedCash===0&&mixedCash+mixedNonCash!==total);
 const belowMinimum=(r:Row)=>{const p=products.find(p=>p.id===r.productId);return !receipt&&p?.minimumPrice!=null&&lineAmount(r)<Math.round(Number(p.minimumPrice)*100)*r.quantity;};
 const needsLineApproval=(r:Row)=>!!r.complimentary||belowMinimum(r)||(r.priceMode==="WHOLESALE"&&!selectedCustomer?.wholesale&&!permissions.includes("sales.wholesale.override"));
 const flagged=receipt?[]:rows.filter(needsLineApproval);
 const needsApproval=flagged.length>0;
 const canReadCosts=permissions.includes(COST_READ);
 const approvalLines=flagged.length?flagged:rows;
 const invalidPrices=rows.some(r=>!Number.isInteger(r.quantity)||r.quantity<1||r.quantity>1_000_000||!Number.isFinite(lineAmount(r))||
  (receipt?(r.cost===""||Number(r.cost)<0):(
   (products.find(p=>p.id===r.productId)?.hasCost===false&&!returnQuantities[r.productId])||(!r.complimentary&&lineAmount(r)<=0)||
   (r.priceMode==="MANUAL"&&!r.manualPrice)||
   (r.finalUnitPrice!==undefined&&(r.finalUnitPrice===""||Number(r.finalUnitPrice)<=0))||
   Number(r.discountPercent)<0||Number(r.discountPercent)>100||Number(r.discountAmount)<0
  )));
 const invalid=rows.some(r=>products.find(p=>p.id===r.productId)?.active===false)||invalidPrices||
  (!receipt&&(mixedInvalid||(payment==="TRANSFER"&&!transferBank)||needsApproval&&!approved||total<=0||discountCents<0||(payment==="CASH"&&cashCents<total)))||(receipt&&!rows.length)||invalidServices;
 function add(p:Product){
  const limit=receipt?1_000_000:p.available??0;
  if(limit<=0)return;
  setRows(current=>{
   const existing=current.find(row=>row.productId===p.id);
   if((existing?.quantity??0)>=limit)return current;
   const line:Row=existing?{...existing,quantity:existing.quantity+1}:{
    productId:p.id,quantity:1,cost:receipt?p.purchaseCost??"":"",priceMode:"RETAIL",discountPercent:"0",
    discountType:"PERCENT",discountAmount:"0",manualPrice:"",
   };
   return [line,...current.filter(row=>row.productId!==p.id)];
  });
  if(ticketLines.current)ticketLines.current.scrollTop=0;
 }
 function removeOne(id:string){
  setRows(current=>current.flatMap(row=>row.productId!==id?[row]:row.quantity>1?[{...row,quantity:row.quantity-1}]:[]));
 }
 function changeQuantity(id:string,quantity:number){setRows(current=>current.map(r=>r.productId===id?{...r,quantity}:r));}
 async function clearTicket(){
  if(approval&&!receipt){
   setBusy(true);
   try{await discardTicketApprovalAction(referenceKey);}
   catch{setApprovalMessage("No se pudo cerrar la solicitud. Intenta nuevamente.");return;}
   finally{setBusy(false);}
  }
  setApproval(null);
  setRows([]);
  setServices({shippingAmount:null,repairAmount:null});
 }
 return <form action={submitCheckout} onSubmit={event=>{event.preventDefault();if(pending)return;const data=new FormData(event.currentTarget);startTransition(()=>submitCheckout(data));}} className={`pos-terminal ${receipt?"receipt-terminal":""}`}><input type="hidden" name="key" value={referenceKey}/><input type="hidden" name="items" value={JSON.stringify(rows)}/>{!receipt&&<><input type="hidden" name="discount" value="0"/>{correctionId&&<input type="hidden" name="correctionOfId" value={correctionId}/>}{paymentRows&&<input type="hidden" name="payments" value={JSON.stringify(paymentRows)}/>}<input type="hidden" name="customerId" value={customerId}/><input type="hidden" name="approvalId" value={approved?approvalId:""}/></>}{sessionId&&<input type="hidden" name="sessionId" value={sessionId}/>}
 <section className="product-browser"><div className="panel-heading"><div><span className="eyebrow">{receipt?"MERCANCÍA":"NUEVA VENTA"}</span><h2>{receipt?"Selecciona productos":"¿Qué vamos a vender?"}</h2></div><span className="subtle-badge">{productTotal} productos</span></div>
 <div className="product-search"><AdminIcon name="search" size={21}/><input ref={searchInput} aria-label="Buscar productos por nombre o código del producto" value={search} onChange={e=>{setSearch(e.target.value);setProductPage(1);}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void scanCode();}}} placeholder="Busca un producto o escanea su código…" autoComplete="off"/><span className="search-hint">Código ↵</span>{search&&<button type="button" aria-label="Limpiar búsqueda" onClick={()=>{setSearch("");searchInput.current?.focus();}}><AdminIcon name="close" size={16}/></button>}</div>
 {categories.length>0&&<div className="category-tabs" aria-label="Filtrar productos por categoría"><button type="button" className={!category?"selected":""} aria-pressed={!category} onClick={()=>{setCategory("");setProductPage(1);}}>Todos</button>{categories.map(c=><button type="button" key={c} className={category===c?"selected":""} aria-pressed={category===c} onClick={()=>{setCategory(c);setProductPage(1);}}>{c}</button>)}</div>}
 {searchError&&<p role="alert" className="my-3 text-red-700">{searchError}</p>}<div className="product-card-grid" aria-busy={loadingProducts}>{selected.map((p,i)=>{
   const qty=rows.find(row=>row.productId===p.id)?.quantity??0;
   const out=!receipt&&(p.available??0)<=0;
   const atLimit=qty>=(receipt?1_000_000:p.available??0);
   return <div key={p.id} className="pos-product-tile">
    <button type="button" aria-label={`Agregar una unidad de ${p.name}`} onClick={()=>add(p)} disabled={out||atLimit} className={`pos-product-card ${qty?"in-ticket":""}`}><div className={`product-visual tone-${i%4}`}>{p.image?<img src={p.image} alt="" loading="lazy"/>:<AdminIcon name="box" size={34}/>}{qty===0&&<span className="product-add"><AdminIcon name="plus" size={16}/></span>}</div><span className="product-code">{p.sku}</span><strong>{p.name}</strong>{!receipt&&permissions.includes("sales.discount.manual")&&Number(p.maxRetailDiscount)>0&&<small className="text-teal-700">Descuento general hasta {p.maxRetailDiscount} %</small>}{!receipt&&permissions.includes("sales.discount.manual")&&Number(p.maxRetailDiscountAmount)>0&&<small className="text-teal-700">Tope general RD$ {p.maxRetailDiscountAmount} / ud.</small>}<span className="product-card-bottom"><span>{receipt?"Agregar":currency(Math.round(Number(p.price)*100))}</span>{!receipt&&<small className={out?"out-of-stock":"stock-status"}>{out?"Agotado":`${p.available} disp.`}</small>}</span></button>
    <div className="product-card-quantity" role="group" aria-label={`Cantidad de ${p.name}`}>
     <button type="button" aria-label={`Restar una unidad de ${p.name} desde el catálogo`} disabled={qty===0} onClick={()=>removeOne(p.id)}><AdminIcon name="minus" size={14}/></button>
     <output aria-live="polite">{qty}</output>
     <button type="button" aria-label={`Sumar una unidad de ${p.name} desde el catálogo`} disabled={out||atLimit} onClick={()=>add(p)}><AdminIcon name="plus" size={14}/></button>
    </div>
   </div>;
  })}</div>
 {!selected.length&&<div className="product-empty"><AdminIcon name="search" size={32}/><h3>{products.length?"No encontramos ese producto":"Aún no hay productos"}</h3><p>{products.length?"Prueba otro nombre, Código del producto o categoría.":"Agrega productos y recibe mercancía para empezar."}</p></div>}
 <div className="my-4 flex items-center justify-between gap-3"><button type="button" disabled={productPage<=1||loadingProducts} onClick={()=>setProductPage(p=>p-1)}>← Anterior</button><span className="text-sm">{loadingProducts?"Buscando…":`Página ${productPage} de ${productPages} · ${productTotal} productos`}</span><button type="button" disabled={productPage>=productPages||loadingProducts} onClick={()=>setProductPage(p=>p+1)}>Siguiente →</button></div><p className="browser-footnote">La búsqueda consulta todos los productos. Cambiar de página conserva el ticket.</p></section>
 <section className="checkout-panel"><div className="checkout-heading"><span className="checkout-icon"><AdminIcon name={receipt?"truck":"receipt"}/></span><div><h2>{receipt?"Entrada de mercancía":"Ticket de venta"}</h2><p>{rows.reduce((n,r)=>n+r.quantity,0)} unidades · {rows.length} productos</p></div><strong className="heading-total" aria-live="polite">{currency(total)}</strong>{rows.length>0&&<button type="button" className="clear-ticket" disabled={pending||busy} onClick={()=>void clearTicket()}>Vaciar</button>}</div>
 {receipt?<div className="receipt-details"><label>Ubicación<select name="locationId" required value={locationId} onChange={e=>{setLocationId(e.target.value);setPageProducts([]);setLoadingProducts(true);setProductPage(1);}}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><div><p className="text-sm font-medium">Proveedor</p><SearchSelect name="supplierId" type="suppliers" label="proveedor" required initial={initialSupplier?[initialSupplier]:[]} value={initialSupplier?.id} onSelect={(_,option)=>setSupplier(option?.name??"")}/><a className="mt-2 inline-block text-sm font-semibold text-teal-800 underline" href="/admin/proveedores?from=entradas">Registrar proveedor</a></div><label>Factura / referencia de compra<input name="reference" required maxLength={150} placeholder="Número del documento"/></label></div>:<div className="customer-field"><div>Cliente registrado<SearchSelect type="customers" label="cliente" initial={customers} onSelect={(id,option)=>{setCustomerId(id);if(option)setCustomerChoices(current=>[...current.filter(c=>c.id!==id),{id,name:option.name,wholesale:option.wholesale??false}]);}}/></div><label>Nombre<input name="customerName" value={resolvedName} readOnly={!!customerId} onChange={e=>setCustomerName(e.target.value)} maxLength={150} placeholder="Consumidor · nombre opcional"/></label><small>{selectedCustomer?.wholesale?"Cliente habilitado para precio al por mayor.":"Tarifa mayorista requiere cliente habilitado, permiso o autorización."}</small></div>}
 {correctionFields}<div ref={ticketLines} className="ticket-lines" aria-label="Productos del documento">{!rows.length?<div className="ticket-empty"><span><AdminIcon name="bag" size={30}/></span><h3>{receipt?"La entrada está vacía":servicesTotal>0?"Factura de servicios":"Sin mercancía"}</h3><p>{receipt?"Los productos que selecciones aparecerán aquí.":servicesTotal>0?"Puedes cobrar los servicios sin agregar mercancía.":"Agrega productos o selecciona un servicio abajo."}</p></div>:rows.map(r=>{const p=products.find(p=>p.id===r.productId)!;return <div key={r.productId} className={`ticket-line ${!receipt&&lineDiscount(r)>0?"has-discount":""}`}><div className="ticket-line-title"><div><strong>{p.name}</strong><small>{p.sku}</small></div><button type="button" className="remove-line" aria-label={`Quitar ${p.name}`} onClick={()=>setRows(current=>current.filter(v=>v.productId!==r.productId))}><AdminIcon name="close" size={16}/></button></div><div className={receipt?"ticket-line-controls":"compact-line-controls"}><div className="compact-quantity-field">{!receipt&&<span className="compact-field-caption">Cantidad</span>}<div className="quantity-control"><button type="button" aria-label={`Restar una unidad de ${p.name}`} disabled={r.quantity<=1} onClick={()=>changeQuantity(r.productId,r.quantity-1)}><AdminIcon name="minus" size={14}/></button><input aria-label={`Cantidad ${p.sku}`} type="number" min={1} max={receipt?1000000:p.available} required value={r.quantity||""} onChange={e=>changeQuantity(r.productId,Number(e.target.value))}/><button type="button" aria-label={`Sumar una unidad de ${p.name}`} disabled={!receipt&&r.quantity>=(p.available??0)} onClick={()=>add(p)}><AdminIcon name="plus" size={14}/></button></div></div>
 {receipt?<div className="line-cost"><label>Costo RD$<input aria-label={`Costo ${p.sku}`} type="number" min={0} step="0.0001" value={r.cost} required placeholder="0.0000" onChange={e=>updateRow(r.productId,{cost:e.target.value})}/></label><ReceiptCostHistory productId={r.productId} supplier={supplier} cost={r.cost}/></div>:<div className="compact-price-field"><span className="compact-field-caption">{r.priceMode==="MANUAL"?"Precio manual":r.priceMode==="WHOLESALE"?"Mayorista":r.priceMode==="RETAIL2"?"General 2":"General 1"} · RD$ / ud.</span><div className={`compact-unit-price ${lineDiscount(r)>0?"is-adjusted":""}`}>
 <input aria-label={`Precio final ${p.sku}`} type="number" min={r.complimentary?"0":"0.01"} step="0.01" readOnly={!!r.complimentary} required onBlur={()=>{if(needsLineApproval(r)&&!approved&&approvalStatus!=="PENDING"&&!invalidPrices){setApprovalMessage("");setApprovalOpen(true);}}} value={r.complimentary?"0.00":r.priceMode==="MANUAL"?r.manualPrice:r.finalUnitPrice??(lineAmount(r)/r.quantity/100).toFixed(2)} onChange={e=>updateRow(r.productId,r.priceMode==="MANUAL"?{manualPrice:e.target.value,discountPercent:"0",discountAmount:"0",finalUnitPrice:undefined}:{finalUnitPrice:e.target.value,discountType:"AMOUNT",discountPercent:"0",discountAmount:"0"})}/>
 <div className="compact-tariff-trigger"><AdminIcon name="arrow" size={13}/><select aria-label={`Tarifa ${p.sku}`} title="Seleccionar precio" disabled={!!r.complimentary} value={r.priceMode} onChange={e=>updateRow(r.productId,{priceMode:e.target.value as Row["priceMode"],discountPercent:"0",discountAmount:"0",manualPrice:e.target.value==="MANUAL"?(lineAmount(r)/r.quantity/100).toFixed(2):"",finalUnitPrice:undefined})}><option value="RETAIL">General 1 · RD$ {p.price}</option>{p.retailPrice2!=null&&<option value="RETAIL2">General 2 · RD$ {p.retailPrice2}</option>}{p.wholesalePrice!=null&&<option value="WHOLESALE">Al por mayor · RD$ {p.wholesalePrice}</option>}{p.allowManualPrice&&permissions.includes("sales.price.manual")&&<option value="MANUAL">Precio manual</option>}</select></div></div></div>}
 <div className="compact-line-total">{!receipt&&<span className="compact-field-caption">Importe</span>}<strong>{currency(lineAmount(r))}</strong></div></div>
 {!receipt&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!r.complimentary} onChange={event=>updateRow(r.productId,{complimentary:event.target.checked?true:undefined,priceMode:"RETAIL",manualPrice:"",finalUnitPrice:undefined,discountPercent:"0",discountAmount:"0"})}/> Bonificar producto</label>}{!receipt&&<div className={`compact-line-meta ${belowMinimum(r)?"has-error":""}`} role={belowMinimum(r)?"alert":undefined}><span>{!canReadCosts?(p.hasCost===false?"Producto sin valoración":""):p.minimumPrice==null?"Falta costo registrado":`Mín. RD$ ${p.minimumPrice} / ud.`}{belowMinimum(r)&&p.minimumPrice!=null?" · Requiere autorización":""}</span>{lineDiscount(r)>0&&<span className="compact-saving" aria-live="polite">Desc. −{currency(lineDiscount(r))}</span>}{(lineDiscount(r)>0||r.finalUnitPrice!==undefined)&&<button type="button" aria-label={`Restablecer precio de ${p.name}`} onClick={()=>updateRow(r.productId,{complimentary:undefined,finalUnitPrice:undefined,discountPercent:"0",discountAmount:"0"})}>Restablecer</button>}</div>}
 {!receipt&&p.active===false&&<p role="alert" className="line-floor line-floor-error">Producto inactivo. Retíralo o habilítalo antes de cobrar.</p>}{receipt&&(permissions.includes("catalog.manage")||permissions.includes("pricing.manage"))&&<details className="my-3 rounded-lg bg-teal-50 p-3"><summary>Precios y descuentos aprobados (opcional)</summary><label className="my-2 block"><input type="checkbox" checked={!!r.pricing} onChange={e=>updateRow(r.productId,{pricing:e.target.checked?{}:undefined})}/> Actualizar reglas del producto en esta entrada</label>{r.pricing&&<div className="grid gap-3">{[["retailPrice2","Precio general 2 RD$"],["minMarkupPercent","Mínimo sobre costo % (solo eleva el de empresa)"],["wholesalePrice","Precio al por mayor RD$"],["maxRetailDiscount","Descuento máximo general %"],["maxWholesaleDiscount","Descuento máximo mayorista %"],["maxRetailDiscountAmount","Descuento máximo general RD$ / unidad"],["maxWholesaleDiscountAmount","Descuento máximo mayorista RD$ / unidad"]].map(([key,label])=><label key={key}>{label}<input type="number" min={key==="minMarkupPercent"?0.01:0} max={key.endsWith("Amount")||key==="wholesalePrice"||key==="retailPrice2"?undefined:key==="minMarkupPercent"?1000:100} step="0.01" placeholder="Conservar actual" value={r.pricing?.[key as "wholesalePrice"]??""} onChange={e=>{const pricing={...r.pricing};if(e.target.value==="")delete pricing[key as "wholesalePrice"];else pricing[key as "wholesalePrice"]=e.target.value;updateRow(r.productId,{pricing});}}/></label>)}<label><input type="checkbox" checked={r.pricing.allowManualPrice??p.allowManualPrice??false} onChange={e=>updateRow(r.productId,{pricing:{...r.pricing,allowManualPrice:e.target.checked}})}/> Permitir precio manual autorizado</label></div>}</details>}</div>})}</div>
 {!receipt&&<fieldset className="my-4 space-y-3 rounded-xl border border-slate-200 p-4">
   <legend className="px-2 font-semibold">Servicios</legend>
   {SALE_SERVICES.map(({field},index)=><div key={field}>
     <label className="flex items-center gap-2 font-medium">
       <input type="checkbox" checked={services[field]!==null} onChange={event=>{
         const checked=event.target.checked;
         setServices(current=>({...current,[field]:checked?"":null}));
       }}/>
       {index===0?"¿Lleva envío?":"Agregar reparación"}
     </label>
     {services[field]!==null&&<label className="mt-2 block text-sm">{index===0?"Monto del envío (RD$)":"Monto de la reparación (RD$)"}
       <input name={field} type="number" min="0" step="0.01" required placeholder="0.00" value={services[field]??""}
         onChange={event=>{const value=event.target.value;setServices(current=>({...current,[field]:value}));}}
         className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"/>
     </label>}
   </div>)}
 </fieldset>}
 {correctionTotal&&<p className="my-4 rounded-lg bg-amber-50 p-4 text-sm">Factura anterior: {currency(Math.round(Number(correctionTotal)*100))} · Nueva: {currency(total)} · {total>=Math.round(Number(correctionTotal)*100)?"Diferencia por cobrar":"Diferencia a devolver"}: {currency(Math.abs(total-Math.round(Number(correctionTotal)*100)))}. {keepCash?"El cuadre registrará solo esta diferencia.":"Completa los datos del pago corregido."}</p>}<div className="checkout-summary"><div className="summary-line"><span>{!receipt&&servicesTotal>0?"Subtotal de mercancía":"Subtotal"}</span><span>{currency(subtotal)}</span></div>{!receipt&&<div className="summary-line"><span>Descuentos por producto</span><span>{currency(discountCents)}</span></div>}{!receipt&&servicesTotal>0&&<div className="summary-line"><span>Servicios</span><span>{currency(servicesTotal)}</span></div>}<div className="total-line" aria-live="polite"><span>Total estimado</span><strong>{currency(total)}</strong></div>
 {!receipt&&keepCash&&<div className="my-4 rounded-lg bg-slate-50 p-3 text-sm"><input type="hidden" name="paymentMethod" value="CASH"/><input type="hidden" name="tendered" value={(total/100).toFixed(2)}/><p>Se conserva el pago en efectivo.</p><button type="button" className="mt-2 text-teal-700 underline" onClick={()=>{setTendered((total/100).toFixed(2));setChangePayment(true);}}>Cambiar datos del pago</button></div>}
 {!receipt&&payment==="CREDIT"&&<p><input type="hidden" name="paymentMethod" value="CASH"/>Se conserva la venta a crédito y se aplican los abonos existentes.</p>}
 {!receipt&&!keepCash&&payment!=="CREDIT"&&<><fieldset className="payment-options"><legend>Forma de pago</legend><input type="hidden" name="paymentMethod" value={payment}/>{[{key:"CASH",label:"Efectivo",icon:"cash"},{key:"CARD",label:"Tarjeta",icon:"card"},{key:"TRANSFER",label:"Transferencia",icon:"transfer"},{key:"MIXED",label:"Pago mixto",icon:"card"}].map(m=><button type="button" key={m.key} className={payment===m.key?"selected":""} aria-pressed={payment===m.key} onClick={()=>setPayment(m.key)}><AdminIcon name={m.icon} size={20}/>{m.label}</button>)}</fieldset>{payment==="CASH"?<><div className="cash-received"><label>{correctionId?"Total corregido en efectivo":"Efectivo recibido"}<input name="tendered" type="number" min={0} step="0.01" required value={tendered} placeholder="0.00" onChange={e=>setTendered(e.target.value)}/></label><button type="button" disabled={!total} onClick={()=>setTendered((total/100).toFixed(2))}>Monto exacto</button></div><div className={`change-line ${cashCents>=total&&total>0?"change-ready":""}`} aria-live="polite"><span>{cashCents<total?"Pendiente por recibir":"Cambio a devolver"}</span><strong>{currency(cashCents<total?total-cashCents:change)}</strong></div></>:<p className="payment-note"><AdminIcon name="check" size={16}/>Confirma que recibiste el pago antes de cobrar.</p>}</>}
 {!receipt&&(needsApproval||currentApproval||(!canReadCosts&&/requiere una autorización/i.test(checkout.error)))&&<section className="my-4 space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4" aria-live="polite">
  <strong>{approved?"Autorización recibida":approvalStatus==="PENDING"?"Solicitud enviada":approvalStatus==="ADJUSTED"?"El autorizador propuso otro precio":"El ticket requiere autorización"}</strong>
  <p className="text-sm">{approved?"Revisa el total y continúa con el cobro.":approvalStatus==="PENDING"?"El autorizador recibirá el aviso en Chico Boy. La respuesta se actualizará aquí.":approvalStatus==="REJECTED"?"Solicitud rechazada. Corrige el precio o solicita otra revisión.":approvalStatus==="EXPIRED"?"La solicitud venció. Puedes enviar otra.":approvalStatus==="ADJUSTED"?currentApproval?.adjustments.map(a=>`${products.find(p=>p.id===a.productId)?.name??"Producto"}: RD$ ${a.price}`).join(" · "):"Hay precios o tarifas fuera de tus límites."}</p>
  {approvalStatus==="ADJUSTED"?<button type="button" onClick={acceptAdjustment} className="rounded-lg bg-teal-700 px-4 py-2 text-white">Aceptar ajuste</button>:!approved&&<button type="button" disabled={busy||invalidPrices} onClick={()=>{setApprovalMessage("");setApprovalOpen(true);}} className="rounded-lg bg-teal-700 px-4 py-2 text-white disabled:opacity-40">{approvalStatus==="PENDING"?"Cambiar autorizador o autorizar en caja":"Solicitar autorización"}</button>}
 </section>}
 {!receipt&&sessionId&&<ApprovalDialog allowSelf adminOnly={rows.some(row=>row.complimentary)} open={approvalOpen} sessionId={sessionId} lines={approvalLines.map(r=>{const p=products.find(p=>p.id===r.productId);return {id:r.productId,name:p?.name??"Producto",requested:currency(Math.round(lineAmount(r)/r.quantity)),minimum:p?.minimumPrice};})} busy={busy} message={approvalMessage} onClose={()=>setApprovalOpen(false)} onRequest={requestApproval}/>}
 {!receipt&&payment==="TRANSFER"&&<div className="my-4 space-y-3"><SearchSelect type="banks" label="cuenta bancaria de Tesorería" required onSelect={id=>setTransferBank(id)}/><label>Referencia de transferencia (opcional)<input value={transferReference} maxLength={100} onChange={e=>setTransferReference(e.target.value)}/></label></div>}
 {!receipt&&payment==="MIXED"&&<section className="my-4 space-y-4 rounded-xl border border-teal-200 bg-teal-50 p-4"><h3 className="font-bold">Distribuir pago</h3>{mixedPayments.map((p,index)=><div key={p.id} className="space-y-2 rounded-lg border bg-white p-3"><label>Forma<select value={p.method} onChange={e=>setMixedPayments(current=>current.map((v,i)=>i===index?{...v,method:e.target.value as typeof p.method,bankId:""}:v))}><option value="CASH">Efectivo recibido</option><option value="TRANSFER">Transferencia</option><option value="CARD">Tarjeta</option></select></label><label>Importe RD$<input aria-label={`Importe pago ${index+1}`} type="number" min="0.01" step="0.01" value={p.amount} onChange={e=>setMixedPayments(current=>current.map((v,i)=>i===index?{...v,amount:e.target.value}:v))}/></label>{p.method==="TRANSFER"&&<><SearchSelect key={p.method} type="banks" label="cuenta bancaria" required onSelect={id=>setMixedPayments(current=>current.map((v,i)=>i===index?{...v,bankId:id}:v))}/><label>Referencia<input maxLength={100} value={p.reference} onChange={e=>setMixedPayments(current=>current.map((v,i)=>i===index?{...v,reference:e.target.value}:v))}/></label></>}<button type="button" className="text-sm text-red-700" onClick={()=>setMixedPayments(current=>current.filter((_,i)=>i!==index))}>Quitar pago</button></div>)}<button type="button" disabled={mixedPayments.length>=10} className="rounded-lg border border-teal-600 p-2" onClick={()=>setMixedPayments(current=>[...current,{id:crypto.randomUUID(),method:"TRANSFER",amount:"",bankId:"",reference:""}])}>+ Agregar otro pago / banco</button><p className="text-sm">Recibido: {currency(mixedCash+mixedNonCash)} · Pendiente: {currency(Math.max(0,total-mixedCash-mixedNonCash))} · Cambio en efectivo: {currency(mixedChange)}</p><p className="text-xs">El cambio solo procede del efectivo; tarjetas y transferencias no pueden superar el total.</p></section>}
 {correctionId&&invalid&&<p className="my-3 text-sm text-amber-800">{invalidServices?"Completa el importe de los servicios.":!rows.length&&servicesTotal===0?"Agrega un producto o un servicio.":invalidPrices?"Revisa la cantidad, el precio y el costo de las líneas.":needsApproval&&!approved?"Solicita autorización para el precio marcado.":payment==="TRANSFER"&&!transferBank?"Selecciona el banco.":mixedInvalid?"Completa los importes del pago mixto.":payment==="CASH"&&cashCents<total?"Indica el total corregido en efectivo.":"Revisa el importe y los productos de la factura."}</p>}
 {checkout.error&&<p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{checkout.error}</p>}
 {receipt&&permissions.includes("accounting.read")&&<SupplierPaymentFields receipt accounts={treasuryAccounts} total={(total/100).toFixed(2)} locationId={locationId}/>}
 <Submit pending={pending} receipt={receipt} total={total} disabled={invalid} correction={!!correctionId}/><p className="checkout-disclaimer">{receipt?"Se actualizarán las existencias y el costo promedio.":"Comprobante interno · sin valor fiscal. Los precios y existencias se verifican al confirmar."}</p><details className="operation-reference"><summary>Referencia de operación</summary><span>{referenceKey}</span><p>Si se interrumpe la conexión, conserva esta dirección y reintenta la misma referencia.</p></details></div></section></form>;
}
