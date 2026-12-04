import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import sharp from 'sharp';
import {saveBranding} from '../src/modules/branding/service.ts';
export async function run(origin,cookie,db){
 if(process.env.LOCAL_CHECK!=='1'||!process.env.LOCAL_DATA_DIR||resolve(process.env.LOCAL_DATA_DIR)===resolve('.local'))throw Error('Solo base aislada');
 const u=await db.user.findUniqueOrThrow({where:{email:'admin@chicoboy.local'},include:{roles:{include:{role:{include:{permissions:true}}}}}}),actor={id:u.id,active:true,permissions:[...new Set(u.roles.flatMap(r=>r.role.permissions.map(p=>p.permissionKey)))],locationIds:[]};
 const bytes=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" rx="40" fill="#0f766e"/><text x="80" y="260" fill="white" font-size="180" font-family="Arial" font-weight="bold">MI NEGOCIO</text></svg>')).png().toBuffer(),form=new FormData();form.set('logo',new File([new Uint8Array(bytes)],'prueba.png',{type:'image/png'}));form.set('printerProfile','POS80_01_V7');await saveBranding(db,actor,form);
 const email='vista-logo@test.local';if(!await db.user.findUnique({where:{email}})){const r=await fetch(origin+'/admin/usuarios',{headers:{cookie}}),html=await r.text(),f=html.match(/<form\b[\s\S]*?<\/form>/g).find(f=>f.includes('name="password"')),name=f.match(/name="(\$ACTION_ID_[^"]+)"/)[1],body=new FormData();for(const [k,v] of Object.entries({[name]:'',email,password:'Vista-Logo-2026-Aa1!',name:'Vista prueba aislada',role:'ADMIN',active:'on'}))body.set(k,v);const res=await fetch(origin+'/admin/usuarios',{method:'POST',headers:{cookie,Origin:origin},body,redirect:'manual'});if(res.status!==303)throw Error('No se pudo preparar vista');}
 const sale=await db.posSale.findFirstOrThrow({orderBy:{createdAt:'desc'}});console.log('VISTA AISLADA LISTA: factura '+sale.id);const start=Date.now(),flag=resolve('../../work/verification/branding-visual-done');while(!existsSync(flag)&&Date.now()-start<300000)await new Promise(r=>setTimeout(r,1000));console.log('Revisión visual finalizada.');
}
