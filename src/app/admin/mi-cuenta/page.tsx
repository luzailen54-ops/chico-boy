import {requirePermission} from '@/modules/identity/access';
import {db} from '@/infrastructure/database';
import {PasswordForm,RecoveryForm,UsernameForm} from './forms';
export default async function MyAccount(){const actor=await requirePermission('admin.access'),user=await db.user.findUniqueOrThrow({where:{id:actor.id},include:{roles:{include:{role:true}}}});return <><div className="page-heading"><div><h1>Mi cuenta</h1><p>{user.name} · {user.email}</p></div></div><UsernameForm username={user.username}/><PasswordForm/>{user.roles.some(r=>r.role.key==='SUPERADMIN')&&<RecoveryForm/>}</>;}
