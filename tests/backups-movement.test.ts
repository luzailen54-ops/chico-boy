import {describe,it,expect} from "vitest";
import {nextBackupTime} from "@/modules/backups/schedule";
import {backupFile} from "@/modules/backups/archive";
import {queueBackup,configureBackups} from "@/modules/backups/service";
import {movementLabel} from "@/modules/pos/product-movement";
describe("Programación y acceso a respaldos",()=>{
 it("programa en hora RD, pasa al día siguiente y ejecuta una vez por día",()=>{expect(nextBackupTime(new Date('2026-11-29T05:00:00Z'),2).toISOString()).toBe('2026-11-29T06:00:00.000Z');expect(nextBackupTime(new Date('2026-11-29T06:00:00Z'),2).toISOString()).toBe('2026-11-30T06:00:00.000Z');expect(nextBackupTime(new Date('2026-12-31T23:59:00Z'),23).toISOString()).toBe('2027-01-01T03:00:00.000Z');expect(()=>nextBackupTime(new Date(),24)).toThrow();});
 it("rechaza nombres ajenos al almacén de copias",()=>{for(const name of ['../database.zip','C:/secret.zip','a.zip','00000000-0000-0000-0000-000000000000.zip/../config.json'])expect(()=>backupFile(name)).toThrow();expect(backupFile('00000000-0000-0000-0000-000000000000.zip')).toContain('00000000-0000-0000-0000-000000000000.zip');});
 it("bloquea solicitudes y programación sin permiso y retención insuficiente",async()=>{const actor={id:'cashier',active:true,permissions:['sales.use'],locationIds:[]};await expect(queueBackup({} as never,actor)).rejects.toThrow('permiso');await expect(configureBackups({} as never,actor,true,2,7)).rejects.toThrow('permiso');await expect(configureBackups({} as never,{...actor,permissions:['settings.manage']},true,2,1)).rejects.toThrow('2 y 90');});
});
describe("Análisis del movimiento de mercancía",()=>{
 it("distingue demanda baja, alta, sin ventas y ventas totalmente anuladas",()=>{expect(movementLabel(0,0,0,5)).toBe('Sin ventas');expect(movementLabel(5,0,5,5)).toBe('Bajo movimiento');expect(movementLabel(6,0,6,5)).toBe('Mayor movimiento');expect(movementLabel(6,6,0,5)).toBe('Sin venta neta');expect(movementLabel(0,2,-2,5)).toBe('Sin venta neta');});
});
