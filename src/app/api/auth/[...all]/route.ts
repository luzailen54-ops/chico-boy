import { getAuth } from "@/modules/identity/auth";
export const GET = (request: Request) => getAuth().handler(request);
export const POST = (request: Request) => getAuth().handler(request);
