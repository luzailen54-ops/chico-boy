import {db} from "@/infrastructure/database";
import {getPrincipal} from "@/modules/identity/access";
import sharp from "sharp";
export async function GET(request:Request){
 const actor=await getPrincipal();if(!actor?.active||!actor.permissions.includes("admin.access"))return new Response(null,{status:404});
 const print=new URL(request.url).searchParams.get("use")==="print",branding=await db.companyBranding.findUnique({where:{companyId:"main"}}),data=print?(branding?.printLogo??branding?.logo):branding?.logo;
 if(!data)return new Response(null,{status:404});
 const bytes=print?await sharp(data).flatten({background:"white"}).greyscale().png().toBuffer():data;
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"image/png","X-Content-Type-Options":"nosniff","Cache-Control":"private, max-age=60"}});
}
