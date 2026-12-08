import { z } from "zod";
import { db } from "@/infrastructure/database";
import { claimDrawerToken, reportDrawerResult } from "@/modules/pos/drawer-opening";
import { PosError } from "@/modules/pos/domain";

const input=z.object({token:z.string().regex(/^[A-Za-z0-9_-]{43}$/),operation:z.enum(["claim","sent","failed"])});

export async function POST(request:Request){
  if(!request.headers.get("content-type")?.startsWith("application/json"))return new Response(null,{status:415});
  const reader=request.body?.getReader();
  if(!reader)return new Response(null,{status:400});
  const bytes=new Uint8Array(256);
  let length=0;
  let payload:unknown;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(value.length>bytes.length-length){await reader.cancel();return new Response(null,{status:400});}
      bytes.set(value,length);length+=value.length;
    }
    payload=JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)));
  }catch{return new Response(null,{status:400});}
  finally{reader.releaseLock();}
  const data=input.safeParse(payload);
  if(!data.success)return new Response(null,{status:400});
  try{
    const {token,operation}=data.data;
    if(operation==="claim")await claimDrawerToken(db,token);
    else await reportDrawerResult(db,token,operation==="sent");
    return new Response(null,{status:204});
  }catch(error){
    return new Response(null,{status:error instanceof PosError?409:503});
  }
}
