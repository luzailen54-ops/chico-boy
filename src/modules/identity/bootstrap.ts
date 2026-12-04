import type {PrismaClient} from '@/generated/client-commercial/client';
import {hashPassword} from 'better-auth/crypto';
import {z} from 'zod';
import {passwordSchema} from './passwords';
export const initialAdminSchema=z.object({name:z.string().trim().min(2).max(100),email:z.email().transform(v=>v.toLowerCase()),password:passwordSchema,confirmation:z.string()}).refine(v=>v.password===v.confirmation,'Las contraseñas no coinciden.');
export async function createInitialCloudAdmin(db:PrismaClient,input:unknown){const data=initialAdminSchema.parse(input),hashed=await hashPassword(data.password);return db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('identity:initial-admin',0))::text`;
 if(await tx.userRole.count({where:{role:{key:'SUPERADMIN'}}}))throw Error('Ya existe un superadministrador. No se cambió ninguna contraseña.');
 if(await tx.user.count({where:{email:data.email}}))throw Error('Ese correo ya pertenece a un usuario. No se modificó la cuenta.');
 const role=await tx.role.findUniqueOrThrow({where:{key:'SUPERADMIN'}});
 await tx.company.upsert({where:{id:'main'},create:{id:'main',name:'Mi negocio'},update:{}});
 await tx.branch.upsert({where:{id:'main'},create:{id:'main',companyId:'main',code:'MAIN',name:'Sucursal principal'},update:{}});
 const location=await tx.location.upsert({where:{code:'MAIN'},update:{},create:{code:'MAIN',name:'Almacén principal',type:'WAREHOUSE',fulfillsCatalog:true,branchId:'main'}});
 await tx.cashRegister.upsert({where:{code:'CAJA-01'},update:{},create:{id:'main',branchId:'main',locationId:location.id,code:'CAJA-01',name:'Caja principal'}});
 const user=await tx.user.create({data:{name:data.name,email:data.email,roles:{create:{roleId:role.id}}}});
 await tx.account.create({data:{providerId:'credential',accountId:user.id,userId:user.id,password:hashed}});
 for(const key of ['catalog','inventory','orders','imports','sales','accounting'])await tx.moduleSetting.upsert({where:{key},create:{key,enabled:true},update:{enabled:true}});
 await tx.auditEvent.create({data:{actorId:user.id,action:'identity.cloud.bootstrap',entity:'User',entityId:user.id}});
 return {id:user.id,email:user.email};
 },{timeout:30000});}
