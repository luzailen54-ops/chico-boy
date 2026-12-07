'use server';
import {db} from '@/infrastructure/database';
import {requirePermission} from '@/modules/identity/access';
import {changeOwnPassword,generateRecoveryCode,resetUserPassword} from '@/modules/identity/passwords';
import {redirect} from 'next/navigation';
export type SecurityState={error?:string;code?:string;saved?:boolean};
const text=(f:FormData,k:string)=>String(f.get(k)??'');
const message=(e:unknown)=>e instanceof Error&&!('code' in e)&&e.name!=='ZodError'?e.message:'Revisa los datos. La contraseña debe tener entre 6 y 128 caracteres.';
export async function changePasswordAction(_:SecurityState,f:FormData):Promise<SecurityState>{try{const actor=await requirePermission('admin.access');if(text(f,'password')!==text(f,'confirmation'))throw Error('Las contraseñas nuevas no coinciden.');await changeOwnPassword(db,actor,text(f,'current'),text(f,'password'));}catch(e){return {error:message(e)};}redirect('/login?passwordChanged=1');}
export async function recoveryCodeAction(_:SecurityState,f:FormData):Promise<SecurityState>{try{const actor=await requirePermission('admin.access');return {code:await generateRecoveryCode(db,actor,text(f,'current'))};}catch(e){return {error:message(e)};}}
export async function resetPasswordAction(_:SecurityState,f:FormData):Promise<SecurityState>{try{const actor=await requirePermission('identity.manage');if(text(f,'password')!==text(f,'confirmation'))throw Error('Las contraseñas nuevas no coinciden.');await resetUserPassword(db,actor,text(f,'userId'),text(f,'current'),text(f,'password'));return {saved:true};}catch(e){return {error:message(e)};}}

export async function saveUsernameAction(_: SecurityState, form: FormData): Promise<SecurityState> {
  const actor = await requirePermission('admin.access');
  const username = text(form, 'username').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,30}$/.test(username)) {
    return { error: 'Usa de 3 a 30 letras sin acentos, números, puntos o guiones bajos.' };
  }
  try {
    await db.user.update({ where: { id: actor.id }, data: { username } });
    return { saved: true };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'P2002') {
      return { error: 'Ese nombre de usuario ya está en uso.' };
    }
    return { error: 'No se pudo guardar el nombre de usuario. Intenta nuevamente.' };
  }
}
