import {describe,it,expect} from "vitest";
import {priceLine,productPricingSchema} from "@/modules/pos/pricing";
const product={price:"100",promotionalPrice:null,wholesalePrice:"80",maxRetailDiscount:"10",maxWholesaleDiscount:"5",allowManualPrice:true};
const line={quantity:2,priceMode:"RETAIL",discountPercent:"10"};
const access={wholesaleCustomer:false,wholesaleOverride:false,manualAllowed:false};
describe("Precios y descuentos aprobados",()=>{
 it("aplica descuento por línea con cálculo en centavos",()=>expect(priceLine(product,line,access)).toMatchObject({subtotal:20000,discount:2000,total:18000}));
 it("bloquea descuentos superiores al tope",()=>expect(()=>priceLine(product,{...line,discountPercent:"10.01"},access)).toThrow("máximo aprobado"));
 it("un producto sin regla no admite descuentos adicionales",()=>expect(()=>priceLine({...product,maxRetailDiscount:null},line,access)).toThrow("máximo aprobado"));
 it("usa el tope mayorista solo para un cliente habilitado",()=>{expect(()=>priceLine(product,{...line,priceMode:"WHOLESALE",discountPercent:"5"},access)).toThrow("cliente");expect(priceLine(product,{...line,priceMode:"WHOLESALE",discountPercent:"5"},{...access,wholesaleCustomer:true})).toMatchObject({unitPrice:"80.00",discount:800,total:15200});});
 it("permite excepción mayorista solo con permiso o aprobación",()=>expect(priceLine(product,{...line,priceMode:"WHOLESALE",discountPercent:"0"},{...access,wholesaleOverride:true}).total).toBe(16000));
 it("rechaza tarifa mayorista inexistente",()=>expect(()=>priceLine({...product,wholesalePrice:null},{...line,priceMode:"WHOLESALE",discountPercent:"0"},{...access,wholesaleCustomer:true})).toThrow("configurado"));
 it("precio manual requiere habilitación del producto y permiso",()=>{const manual={...line,manualPrice:"75",discountPercent:"0"};expect(()=>priceLine(product,manual,access)).toThrow("permiso");expect(()=>priceLine({...product,allowManualPrice:false},manual,{...access,manualAllowed:true})).toThrow("no permite");expect(priceLine(product,manual,{...access,manualAllowed:true})).toMatchObject({unitPrice:"75.00",priceMode:"MANUAL",total:15000});});
 it("no acumula descuento sobre un precio manual",()=>expect(()=>priceLine(product,{...line,manualPrice:"75"},{...access,manualAllowed:true})).toThrow("sin añadir"));
 it("el descuento general parte del precio promocional vigente",()=>expect(priceLine({...product,promotionalPrice:"90"},line,access)).toMatchObject({subtotal:18000,discount:1800,total:16200}));
 it("no redondea descuentos por encima de su porcentaje aprobado",()=>expect(priceLine({...product,price:"0.99"},{...line,quantity:1,discountPercent:"5"},access)).toMatchObject({discount:4,total:95}));
 it("valida límites porcentuales y precios",()=>{for(const v of ["-1","100.01","texto"])expect(productPricingSchema.safeParse({maxRetailDiscount:v}).success).toBe(false);expect(productPricingSchema.safeParse({wholesalePrice:"-1"}).success).toBe(false);});
});

describe('Descuentos en montos específicos',()=>{
 it('multiplica el monto por las unidades',()=>expect(priceLine({...product,maxRetailDiscount:null,maxRetailDiscountAmount:'50'},{...line,quantity:3,discountType:'AMOUNT',discountAmount:'50',discountPercent:'0'},access)).toMatchObject({subtotal:30000,discount:15000,total:15000,discountUnitAmount:'50.00'}));
 it('no permite superar el tope en monto',()=>expect(()=>priceLine({...product,maxRetailDiscount:null,maxRetailDiscountAmount:'5'},{...line,discountType:'AMOUNT',discountAmount:'5.01',discountPercent:'0'},access)).toThrow('máximo aprobado'));
 it('respeta el menor límite si hay porcentaje y monto',()=>{expect(()=>priceLine({...product,maxRetailDiscountAmount:'5'},{...line,discountPercent:'6'},access)).toThrow('máximo aprobado');expect(priceLine({...product,maxRetailDiscountAmount:'5'},{...line,discountType:'AMOUNT',discountAmount:'5',discountPercent:'0'},access).total).toBe(19000);});
 it('puede expresar en monto un descuento aprobado en porcentaje',()=>expect(priceLine(product,{...line,discountType:'AMOUNT',discountAmount:'10',discountPercent:'0'},access).discount).toBe(2000));
 it('no acumula monto y porcentaje ni monto y precio manual',()=>{expect(()=>priceLine(product,{...line,discountType:'AMOUNT',discountAmount:'1'},access)).toThrow('no se acumulan');expect(()=>priceLine(product,{...line,manualPrice:'80',discountType:'AMOUNT',discountAmount:'1',discountPercent:'0'},{...access,manualAllowed:true})).toThrow('sin añadir');});
});

describe('Descuentos manuales autorizados',()=>{
 it('aplica porcentaje escrito sin topes previos ni precio manual de producto',()=>{expect(priceLine({...product,allowManualPrice:false,maxRetailDiscount:null},{...line,discountPercent:'15'},{...access,discountOverride:true})).toMatchObject({discount:3000,total:17000,discountOverrideUsed:true,configuredDiscountLimit:0,priceMode:'RETAIL'});});
 it('aplica monto por unidad superior al tope cuando está autorizado',()=>{expect(priceLine(product,{...line,discountType:'AMOUNT',discountAmount:'20',discountPercent:'0'},{...access,discountOverride:true})).toMatchObject({discount:4000,total:16000,discountOverrideUsed:true});});
 it('un permiso de descuento no concede precio manual ni autoriza importes negativos o acumulados',()=>{expect(()=>priceLine(product,{...line,manualPrice:'90',discountPercent:'0'},{...access,discountOverride:true})).toThrow('permiso directo');expect(()=>priceLine(product,{...line,discountType:'AMOUNT',discountAmount:'-1',discountPercent:'0'},{...access,discountOverride:true})).toThrow();expect(()=>priceLine(product,{...line,discountType:'AMOUNT',discountAmount:'1'},{...access,discountOverride:true})).toThrow('no se acumulan');});
});

describe('Precio final por producto',()=>{
 const authorized={...access,discountAllowed:true,discountOverride:true};
 it('calcula automáticamente 20 de descuento al escribir 80 sobre tarifa 100',()=>{expect(priceLine(product,{...line,discountPercent:'0',finalUnitPrice:'80'},authorized)).toMatchObject({unitPrice:'100.00',subtotal:20000,discount:4000,total:16000,discountType:'AMOUNT',discountUnitAmount:'20.00',priceMode:'RETAIL'});});
 it('parte de la tarifa seleccionada, incluida promoción, general 2 y mayorista',()=>{for(const [p,mode,base] of [[{...product,promotionalPrice:'90'},'RETAIL','90.00'],[{...product,retailPrice2:'95'},'RETAIL2','95.00'],[product,'WHOLESALE','80.00']] as const)expect(priceLine(p,{...line,priceMode:mode,discountPercent:'0',finalUnitPrice:'75'},{...authorized,wholesaleCustomer:true})).toMatchObject({unitPrice:base,total:15000});});
 it('no permite precios finales ni descuentos heredados a usuarios restringidos aunque exista un tope',()=>{const restricted={...access,discountAllowed:false};expect(()=>priceLine(product,{...line,discountPercent:'0',finalUnitPrice:'100'},restricted)).toThrow('permiso');for(const item of [line,{...line,discountPercent:'0',discountType:'AMOUNT',discountAmount:'1'}])expect(()=>priceLine(product,item,restricted)).toThrow('Solo los usuarios');expect(priceLine(product,{...line,discountPercent:'0'},restricted).total).toBe(20000);});
 it('permite subir el precio sin generar un descuento, incluso sin precio manual',()=>{
  expect(priceLine({...product,allowManualPrice:false},{...line,discountPercent:'0',finalUnitPrice:'105.25'},authorized))
   .toMatchObject({unitPrice:'105.25',subtotal:21050,total:21050,discount:0,discountOverrideUsed:false,priceMode:'RETAIL'});
 });
 it('rechaza acumulación, valores vacíos, negativos y más de dos decimales',()=>{expect(()=>priceLine(product,{...line,finalUnitPrice:'80'},authorized)).toThrow('acumular');for(const finalUnitPrice of ['0','-1','','80.001','texto'])expect(()=>priceLine(product,{...line,discountPercent:'0',finalUnitPrice},authorized)).toThrow();});
 it('mantiene centavos exactos al multiplicar por cantidad',()=>{expect(priceLine(product,{...line,quantity:3,discountPercent:'0',finalUnitPrice:'79.99'},authorized)).toMatchObject({subtotal:30000,discount:6003,total:23997,discountUnitAmount:'20.01'});});
});
