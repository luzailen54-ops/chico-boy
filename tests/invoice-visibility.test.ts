import {expect,it} from "vitest";
import {invoiceOwnerScope,invoiceStatus,invoiceVisibility} from "@/modules/pos/invoice-visibility";

it("keeps the administrator's invoice list unrestricted",()=>{
  expect(invoiceVisibility({id:"admin",active:true,permissions:["sales.use","sales.read","sales.cancel","inventory.all"],locationIds:[]})).toEqual({});
});

it("attributes a replacement to the original issuer, regardless of who records the correction",()=>{
  const actor={id:"cashier",active:true,permissions:["sales.use"],locationIds:["shop"]};
  const owner={createdById:"cashier",session:{register:{locationId:{in:["shop"]}}}};
  expect(invoiceOwnerScope(actor)).toEqual({OR:[{...owner,correctionOfId:null},{correctionRoot:{original:owner}}]});
  expect(invoiceStatus({correctionOfId:"original",cancellation:null})).toBe("Corregida vigente");
  expect(invoiceStatus({correctionOfId:"original",cancellation:{kind:"CORRECTION"}})).toBe("Factura fue corregida");
});

it("keeps the cashier scoped to their invoices and their replacements",()=>{
  const actor={id:"cashier",active:true,permissions:["sales.use"],locationIds:["shop"]};
  const scope={session:{register:{locationId:{in:["shop"]}}}};
  expect(invoiceVisibility(actor)).toEqual({OR:[
    {...scope,createdById:"cashier"},
    {correctionRoot:{original:{...scope,createdById:"cashier"}}},
  ]});
});
