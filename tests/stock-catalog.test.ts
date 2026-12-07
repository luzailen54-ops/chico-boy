import {it,expect} from 'vitest';
import {stockCatalog,STOCK_CATALOG_LABELS} from '@/modules/imports/stock-catalog';
import {guessStockColumns} from '@/modules/imports/formats';
const classes=[{id:'uno',name:'Marca prueba',slug:'marca-prueba'}];
it('detecta todos los campos nuevos de la plantilla sin colisiones',()=>{const columns=guessStockColumns(Object.values(STOCK_CATALOG_LABELS));expect(Object.keys(STOCK_CATALOG_LABELS).every(k=>columns[k as keyof typeof columns]!==null)).toBe(true);expect(columns.name).toBeNull();});
it('vacíos conservan, no y cero son valores explícitos',()=>{expect(stockCatalog(['','no','1','0'],{active:0,visible:1,featured:2,promotionalPrice:3},[],[])).toEqual({visible:false,featured:true,promotionalPrice:'0.00'});expect(stockCatalog(['QUITAR'],{promotionalPrice:0},[],[])).toEqual({promotionalPrice:null});});
it('reconoce categorías sin tildes y propone nuevas clasificaciones en inventario',()=>{
 expect(stockCatalog(['maquinas','Marca nueva'],{category:0,brand:1},[],[{id:'m',name:'Máquinas',slug:'equipos'}],true)).toEqual({categoryId:'m',newBrandName:'Marca nueva'});
 expect(stockCatalog(['Lubricantes'],{category:0},[],[],true)).toEqual({newCategoryName:'Lubricantes'});
});
it('resuelve marcas y categorías existentes; rechaza valores ambiguos e indicadores inválidos',()=>{expect(stockCatalog(['marca-prueba','Marca prueba'],{brand:0,category:1},classes,classes)).toEqual({brandId:'uno',categoryId:'uno'});expect(()=>stockCatalog(['ausente'],{brand:0},classes,[])).toThrow('Marca');expect(()=>stockCatalog(['quizás'],{visible:0},[],[])).toThrow('Disponible');expect(()=>stockCatalog(['mal url'],{slug:0},[],[])).toThrow('URL');});
