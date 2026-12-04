import {describe,it,expect} from "vitest";
import {pageNumber,pageWindow} from "@/shared/pagination";
describe("Paginación de listas",()=>{
 it("normaliza páginas inválidas y conserva límites",()=>{for(const v of [undefined,"0","-2","abc","2.2","Infinity"])expect(pageNumber(v)).toBe(1);expect(pageNumber("3")).toBe(3);});
 it("carga veinte registros por página",()=>expect(pageWindow(466,2)).toEqual({page:2,pages:24,skip:20,take:20}));
 it("ajusta páginas fuera de rango y listas vacías",()=>{expect(pageWindow(21,100)).toEqual({page:2,pages:2,skip:20,take:20});expect(pageWindow(0,4)).toEqual({page:1,pages:1,skip:0,take:20});});
});
