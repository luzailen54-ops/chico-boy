import sharp from "sharp";
export async function normalizeLogo(file:File){
 if(file.size>2*1024*1024)throw Error("El logo supera 2 MB. Reduce el tamaño del archivo.");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Usa un logo PNG, JPG o WebP. No se admiten SVG, PDF ni archivos animados.");
 try{const bytes=Buffer.from(await file.arrayBuffer()),image=sharp(bytes,{limitInputPixels:16000000,failOn:"warning"}),meta=await image.metadata();
 if(!["png","jpeg","webp"].includes(meta.format??"")||(meta.pages??1)>1)throw Error();
 if(!meta.width||!meta.height||Math.min(meta.width,meta.height)<128||Math.max(meta.width,meta.height)>6000||meta.width/meta.height<0.25||meta.width/meta.height>8)throw Error();
 return await image.rotate().resize({width:1200,height:800,fit:"inside",withoutEnlargement:true}).png().toBuffer();
 }catch{throw Error("El logo no es válido. Usa una imagen estática PNG, JPG o WebP, entre 128 y 6000 píxeles por lado, hasta 16 megapíxeles y sin proporciones extremas.");}
}
