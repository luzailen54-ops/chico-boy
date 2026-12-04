import { existsSync } from "node:fs";
import { PrismaClient } from "../src/generated/client-commercial/client";
import { ROLE_DEFINITIONS } from "../src/modules/identity/policy";
if (existsSync(".env")) process.loadEnvFile();
const db = new PrismaClient();
async function main() {
  await db.$transaction(async tx => {
    const keys = [...new Set(Object.values(ROLE_DEFINITIONS).flatMap(r => [...r.permissions]))];
    for (const key of keys) await tx.permission.upsert({ where: { key }, create: { key }, update: {} });
    // Initial defaults only: rerunning the seed must not overwrite customized roles.
    for (const [key, definition] of Object.entries(ROLE_DEFINITIONS)) {
      await tx.role.upsert({ where: { key }, update: {}, create: { key, name: definition.name,
        permissions: { create: definition.permissions.map(permissionKey => ({ permissionKey })) } } });
    }
    await tx.siteSettings.upsert({ where: { id: "main" }, update: {}, create: { id: "main" } });
    for (const key of ["catalog", "inventory", "orders", "imports", "sales", "routes", "credits", "accounting", "integrations"]) {
      await tx.moduleSetting.upsert({ where: { key }, update: {}, create: { key, enabled: false } });
    }
    await tx.auditEvent.create({ data: { action: "system.seed", entity: "System" } });
  });
  console.log("Roles y configuración inicial preparados. No se crearon productos ni cuentas ficticias.");
}
main().catch(() => { console.error("No se pudo inicializar la base de datos."); process.exitCode = 1; }).finally(() => db.$disconnect());
