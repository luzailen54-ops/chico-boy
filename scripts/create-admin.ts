import { existsSync } from "node:fs";
import { PrismaClient } from "../src/generated/client-commercial/client";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
if (existsSync(".env")) process.loadEnvFile();
const db = new PrismaClient();
async function main() {
  const data = z.object({ name: z.string().trim().min(2).max(100), email: z.email().transform(v => v.trim().toLowerCase()), password: z.string().min(6).max(128) }).parse({
    name: process.env.ADMIN_NAME, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD,
  });
  const password = await hashPassword(data.password);
  await db.$transaction(async tx => {
    const role = await tx.role.findUniqueOrThrow({ where: { key: "SUPERADMIN" } });
    if (await tx.userRole.count({ where: { roleId: role.id } })) throw new Error("Bootstrap already completed");
    const user = await tx.user.create({ data: { name: data.name, email: data.email,
      roles: { create: { roleId: role.id } } } });
    await tx.account.create({ data: { userId: user.id, providerId: "credential", accountId: user.id, password } });
    await tx.auditEvent.create({ data: { actorId: user.id, action: "identity.bootstrap", entity: "User", entityId: user.id } });
  }, { isolationLevel: "Serializable" });
  console.log("Superadministrador creado. Elimina ADMIN_PASSWORD del entorno.");
}
main().catch(() => { console.error("No se creó la cuenta. Verifica los datos, el seed y que no exista otro superadministrador."); process.exitCode = 1; }).finally(() => db.$disconnect());
