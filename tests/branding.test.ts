import {describe,it,expect} from "vitest";
import sharp from "sharp";
import {normalizeLogo} from "@/modules/branding/logo";
import {PRINT_PROFILES} from "@/modules/branding/profiles";
import {readReceiptHeadingLayout} from "@/modules/branding/receipt-layout";
describe("Logo y perfiles de impresión",()=>{
 it("normaliza y reduce sin deformar, conservando transparencia",async()=>{const original=await sharp({create:{width:2400,height:800,channels:4,background:{r:0,g:100,b:80,alpha:0.5}}}).png().toBuffer();const result=await normalizeLogo(new File([new Uint8Array(original)],"logo.png",{type:"image/png"})),meta=await sharp(result).metadata();expect(meta.format).toBe("png");expect(meta.width).toBe(1200);expect(meta.height).toBe(400);expect(meta.hasAlpha).toBe(true);});
 it("rechaza SVG, contenido falso, tamaños pequeños y proporción extrema",async()=>{await expect(normalizeLogo(new File(['<svg/>'],"logo.svg",{type:"image/svg+xml"}))).rejects.toThrow(/PNG/);await expect(normalizeLogo(new File(['no imagen'],"logo.png",{type:"image/png"}))).rejects.toThrow(/válido/);for(const [width,height] of [[80,80],[2000,128]]){const b=await sharp({create:{width,height,channels:3,background:'white'}}).png().toBuffer();await expect(normalizeLogo(new File([new Uint8Array(b)],'logo.png',{type:'image/png'}))).rejects.toThrow(/válido/);}});
 it("rechaza archivos que superen dos MB antes de decodificarlos",async()=>{await expect(normalizeLogo(new File([new Uint8Array(2*1024*1024+1)],'logo.png',{type:'image/png'}))).rejects.toThrow(/2 MB/);});
 it("separa modelo y ancho de papel sin depender de la conexión",()=>{expect(PRINT_PROFILES.POS80_01_V7.paper).toBe('THERMAL80');expect(PRINT_PROFILES.GENERIC80.paper).toBe('THERMAL80');expect(PRINT_PROFILES.GENERIC58.paper).toBe('THERMAL58');expect(PRINT_PROFILES.LETTER.paper).toBe('LETTER');});
 it("solo permite las alineaciones y tipografías del selector",()=>{
  const form=new FormData();
  expect(readReceiptHeadingLayout(form)).toEqual({});
  form.set("receiptAlignment","center");
  form.set("receiptFont","georgia");
  expect(readReceiptHeadingLayout(form)).toEqual({receiptAlignment:"center",receiptFont:"georgia"});
  form.set("receiptFont","constructor");
  expect(()=>readReceiptHeadingLayout(form)).toThrow("tipografía");
 });
});
