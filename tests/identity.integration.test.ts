import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
let requestHeaders = new Headers();
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
import { db } from "@/infrastructure/database";
import { getAuth } from "@/modules/identity/auth";
import { GET as protectedSession } from "@/app/api/admin/session/route";
import { requirePermission } from "@/modules/identity/access";
const enabled = process.env.RUN_DB_TESTS === "1";
describe.skipIf(!enabled)("Identidad sobre PostgreSQL", () => {
  const id = randomUUID(); const email = `test-${id}@example.test`;
  const password = `Test-${randomUUID()}`;
  let token = "";
  beforeAll(async () => {
    const role = await db.role.findUniqueOrThrow({ where: { key: "CATALOG_MANAGER" } });
    await db.user.create({ data: { id, name: "Integration Test", email, roles: { create: { roleId: role.id } } } });
    await db.account.create({ data: { userId: id, providerId: "credential", accountId: id, password: await hashPassword(password) } });
  });
  afterAll(async () => { await db.user.deleteMany({ where: { id } }); await db.$disconnect(); });
  it("rechaza el endpoint administrativo sin sesión", async () => {
    expect((await protectedSession()).status).toBe(401);
  });
  it("impide el registro público", async () => {
    const response = await getAuth().handler(new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email: `other-${id}@example.test`, name: "Unauthorized", password }),
    }));
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await db.user.count({ where: { email: `other-${id}@example.test` } })).toBe(0);
  });
  it("rechaza contraseñas incorrectas", async () => {
    const response = await getAuth().handler(new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password: "Incorrect-password" }),
    }));
    expect(response.status).toBe(401);
  });
  it("crea una sesión persistente y permite el endpoint administrativo", async () => {
    const response = await getAuth().handler(new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password, rememberMe: false }),
    }));
    expect(response.status).toBe(200);
    const cookies = response.headers.getSetCookie().map(v => v.split(";")[0]).join("; ");
    expect(cookies).toContain("session_token");
    requestHeaders = new Headers({ cookie: cookies });
    token = (await response.json()).token;
    expect(await db.session.count({ where: { userId: id } })).toBe(1);
    expect((await protectedSession()).status).toBe(200);
  });
  it("rechaza operaciones con un módulo deshabilitado", async () => {
    await expect(requirePermission("catalog.manage", "catalog")).rejects.toMatchObject({ status: 403 });
  });
  it("bloquea inmediatamente una cuenta desactivada", async () => {
    await db.user.update({ where: { id }, data: { active: false } });
    expect((await protectedSession()).status).toBe(403);
    await db.user.update({ where: { id }, data: { active: true } });
  });
  it("revoca el acceso al eliminar la sesión", async () => {
    await db.session.delete({ where: { token } });
    expect((await protectedSession()).status).toBe(401);
  });
});
