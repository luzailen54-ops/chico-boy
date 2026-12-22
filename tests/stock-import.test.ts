import {describe,it,expect,vi} from "vitest";
import {stockValues,stockMappingSchema,stockPrice,stockName,stockInput} from "@/modules/imports/stock";
import {guessStockColumns} from "@/modules/imports/formats";
import {suggestedReceiptCosts} from "@/modules/pos/purchase-history";
const costQueries=vi.hoisted(()=>({receipts:vi.fn(),balances:vi.fn()}));
vi.mock("@/infrastructure/database",()=>({db:{$queryRaw:costQueries.receipts,stockBalance:{findMany:costQueries.balances}}}));
const cols={sku:0,quantity:1,cost:2};
it("sugiere el costo de una existencia importada sin compras y conserva la prioridad de la compra histórica",async()=>{
 const decimal=(value:string)=>({toFixed:()=>value});
 costQueries.receipts.mockResolvedValue([{productId:"received",unitCost:decimal("125.0000")}]);
 costQueries.balances.mockResolvedValue([
  {productId:"imported",locationId:"shop",averageCost:decimal("400.2500")},
  {productId:"received",locationId:"shop",averageCost:decimal("120.0000")},
 ]);
 const actor={id:"warehouse-user",active:true,permissions:["inventory.manage"],locationIds:["shop"]};
 const result=await suggestedReceiptCosts(actor,[
  {id:"imported",purchaseCost:null},{id:"received",purchaseCost:null},
 ],"shop");
 expect(result.get("imported")).toBe("400.2500");
 expect(result.get("received")).toBe("125.0000");
 expect(costQueries.balances).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({locationId:{in:["shop"]}})}));
});
describe("Migración de existencias",()=>{
 it("conserva ceros del SKU y normaliza el código",()=>expect(stockValues([" 001-abc ","7","12,3456"],cols)).toEqual({sku:"001-ABC",quantity:7,cost:"12.3456",value:"86.42"}));
 it("permite filas en cero sin costo y costos reales de cero",()=>{expect(stockValues(["A","0",""],cols).quantity).toBe(0);expect(stockValues(["A","1","0"],cols).cost).toBe("0.0000");});
 it("exige el costo para cantidades positivas",()=>expect(()=>stockValues(["A","2",""],cols)).toThrow("costo unitario"));
 it("rechaza cantidades negativas, fraccionadas o excesivas",()=>{for(const value of ["-1","1.5","1,000","1000001",""])expect(()=>stockValues(["A",value,"1"],cols)).toThrow();});
 it("rechaza SKU vacío y costo negativo o demasiado preciso",()=>{expect(()=>stockValues(["","1","1"],cols)).toThrow();for(const cost of ["-1","0.00001"])expect(()=>stockValues(["A","1",cost],cols)).toThrow();});
 it("rechaza mapear la misma columna a varios campos",()=>expect(stockMappingSchema.safeParse({kind:"STOCK",locationId:"main",sheet:0,columns:{sku:0,quantity:0,cost:2}}).success).toBe(false));
 it("exige código y almacén pero admite cantidad y costo omitidos",()=>{expect(stockMappingSchema.safeParse({kind:"STOCK",locationId:"",sheet:0,columns:cols}).success).toBe(false);expect(stockMappingSchema.safeParse({kind:"STOCK",locationId:"main",sheet:0,columns:{sku:0}}).success).toBe(true);expect(stockMappingSchema.safeParse({kind:"STOCK",locationId:"main",sheet:0,columns:{}}).success).toBe(false);});
 it("normaliza el precio de venta con dos decimales",()=>{expect(stockPrice(['35,50'],0)).toBe('35.50');expect(stockPrice(['0'],0)).toBe('0.00');});
 it("conserva el precio si falta columna o la celda está vacía",()=>{expect(stockPrice(['25'],null)).toBeNull();expect(stockPrice([''],0)).toBeNull();});
 it("rechaza precios negativos y más de dos decimales",()=>{for(const v of ['-1','5.123'])expect(()=>stockPrice([v],0)).toThrow();});
 it("no permite reutilizar una columna obligatoria como precio",()=>expect(stockMappingSchema.safeParse({kind:'STOCK',locationId:'main',sheet:0,columns:{...cols,price:2}}).success).toBe(false));
 it("mantiene válidos los mapeos anteriores sin precio",()=>expect(stockMappingSchema.parse({kind:'STOCK',locationId:'main',sheet:0,columns:cols}).columns.price).toBeNull());
 it("normaliza la descripción comercial",()=>expect(stockName(['  Máquina de corte inalámbrica  '],0)).toBe('Máquina de corte inalámbrica'));
 it("conserva la descripción cuando falta o está vacía",()=>{expect(stockName([],null)).toBeNull();expect(stockName([' '],0)).toBeNull();});
 it("rechaza descripciones demasiado cortas o extensas",()=>{for(const v of ['A','A'.repeat(161)])expect(()=>stockName([v],0)).toThrow('descripción');});
 it("impide usar la columna de código también como descripción",()=>expect(stockMappingSchema.safeParse({kind:'STOCK',locationId:'main',sheet:0,columns:{...cols,name:0}}).success).toBe(false));
});

describe("Formatos numéricos de otros sistemas",()=>{
 it("acepta unidades con ceros decimales sin redondear fracciones",()=>{expect(stockValues(['A','7.0','431.030'],cols)).toMatchObject({quantity:7,cost:'431.0300'});expect(stockValues(['A','19,00','75.00000'],cols)).toMatchObject({quantity:19,cost:'75.0000'});});
 it("reconoce importes agrupados de ambos formatos regionales",()=>{expect(stockPrice(['RD$ 1,250.50'],0)).toBe('1250.50');expect(stockPrice(['1.250,50'],0)).toBe('1250.50');expect(stockPrice(['1 250,50'],0)).toBe('1250.50');});
 it("admite ceros decimales sobrantes sin perder precisión",()=>{expect(stockPrice(['750.0000'],0)).toBe('750.00');expect(()=>stockPrice(['750.001'],0)).toThrow();});
});

describe('Existencias negativas de sistemas previos',()=>{
 it('requiere una decisión explícita para convertir negativos a cero',()=>{expect(()=>stockValues(['A','-3.0','135'],cols)).toThrow('negativa');expect(stockValues(['A','-3.0','135'],cols,true)).toMatchObject({quantity:0,cost:'135.0000'});expect(()=>stockValues(['A','-3.5','135'],cols,true)).toThrow();});
});

it('reconoce encabezados alternativos y columnas reordenadas',()=>expect(guessStockColumns(['PVP','Artículo','Referencia','Costo promedio','Unidades'])).toMatchObject({price:0,name:1,sku:2,cost:3,quantity:4}));

it('cantidad vacía conserva y cero explícito reemplaza; costo solo con unidades',()=>{expect(stockInput(['A','',''],cols)).toMatchObject({stockProvided:false});expect(stockInput(['A','0',''],cols)).toMatchObject({stockProvided:true,quantity:0});expect(stockInput(['A','5',''],cols,true,true)).toMatchObject({stockProvided:false});expect(()=>stockInput(['A','5',''],cols)).toThrow('costo');expect(stockInput(['A'],{sku:0,quantity:null,cost:null})).toMatchObject({stockProvided:false});});
