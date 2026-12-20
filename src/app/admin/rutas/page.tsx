import {redirect} from "next/navigation";
import {routePath} from "./workspace";

export default async function RoutesPage({searchParams}:{searchParams:Promise<{route?:string}>}){
  const {route}=await searchParams;
  redirect(routePath("inventario",route));
}
