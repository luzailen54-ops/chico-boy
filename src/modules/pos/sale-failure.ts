import { z } from "zod";
import { AccessError } from "@/shared/errors";
import { PosError } from "./domain";

export function saleFailure(error:unknown,key:string) {
 if(error instanceof PosError || error instanceof AccessError)return error.message;
 if(error instanceof z.ZodError)return error.issues[0]?.message??"Revisa los datos de la factura.";
 if(error instanceof SyntaxError)return "Revisa los productos y los datos del pago.";
 const reference=z.uuid().safeParse(key).data;
 const code=error&&typeof error==="object"&&"code" in error&&typeof error.code==="string"&&/^P\d{4}$/.test(error.code)?error.code:undefined;
 const cause=error instanceof Error?error.message:"";
 const floor=/sale_line_floor_valid|La línea requiere una autorización válida del mínimo/i.test(cause);
 console.error("pos.sale.rejected",{reference,code,floor});
 if(floor)return "La base rechazó la excepción de precio. Revisa que la autorización siga vigente y que esté aplicada la actualización de mínimos.";
 if(code==="P2022"||code==="P2021")return "La versión publicada y la base de datos no coinciden. Contacta a un administrador.";
 if(code==="P2034"||code==="P2028")return "La operación se interrumpió. Reintenta con esta misma factura.";
 return reference?`No se pudo guardar. El ticket sigue abierto. Comparte esta referencia con un administrador: ${reference}`:"No se pudo guardar la factura. Intenta nuevamente.";
}
