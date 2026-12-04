declare module "archiver" {
 import {Transform} from "node:stream";
 interface Archive extends Transform {file(path:string,options:{name:string}):this;append(input:string|Buffer,options:{name:string}):this;finalize():Promise<void>;}
 export default function archiver(format:string,options?:{zlib?:{level:number}}):Archive;
}
