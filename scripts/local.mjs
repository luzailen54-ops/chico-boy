import EmbeddedPostgres from "embedded-postgres";
import { PrismaClient } from "../src/generated/client-commercial/client.ts";
import { hashPassword } from "better-auth/crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createServer } from "node:net";
const root = resolve(import.meta.dirname, ".."); process.chdir(root);
const local = process.env.LOCAL_DATA_DIR ? resolve(process.env.LOCAL_DATA_DIR) : join(root, ".local"); mkdirSync(local, { recursive: true });
const temporary = join(local,"tmp"); mkdirSync(temporary, { recursive: true });
const configPath = join(local, "config.json");
const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath,"utf8")) : { databasePassword: randomBytes(32).toString("hex"), authSecret: randomBytes(48).toString("base64url"), adminPassword: randomBytes(18).toString("base64url"), adminEmail: "admin@chicoboy.local" };
if(!existsSync(configPath)) writeFileSync(configPath, JSON.stringify(config), { mode: 0o600 });
const dbPort = Number(process.env.LOCAL_DB_PORT ?? 55440); const appPort = Number(process.env.LOCAL_APP_PORT ?? 3000);
async function checkPort(port) { await new Promise((ok,no) => { const server = createServer(); server.once("error", () => no(new Error(`El puerto ${port} está ocupado. Cierra la otra instancia de Chico Boy.`))); server.listen(port,"127.0.0.1", () => server.close(ok)); }); }
await checkPort(dbPort); await checkPort(appPort);
const env = { ...process.env, DATABASE_URL: `postgresql://chicoboy:${config.databasePassword}@127.0.0.1:${dbPort}/chicoboy`, BETTER_AUTH_URL: `http://localhost:${appPort}`, BETTER_AUTH_SECRET: config.authSecret, LOCAL_DEVELOPMENT: "1", NEXT_TELEMETRY_DISABLED: "1", BACKUP_WORKER_ENABLED:"1", ...(process.env.LOCAL_DATA_DIR?{BACKUP_DATA_DIR:local}:{}), TEMP: temporary, TMP: temporary };
Object.assign(process.env, env);
const pg = new EmbeddedPostgres({ databaseDir: join(local,"database"), user: "chicoboy", password: config.databasePassword, port: dbPort, persistent: true, postgresFlags: ["-h","127.0.0.1"], onLog: () => {}, onError: message => console.error(message) });
let app; let db; let stopping = false;
async function stop() {
  if(stopping) return; stopping = true; app?.kill();
  await db?.$disconnect().catch(() => {});
  const binaries = await import(`@embedded-postgres/${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`);
  if(existsSync(join(local,"database","postmaster.pid"))) {
    const result = spawnSync(binaries.pg_ctl,["-D",join(local,"database"),"-m","fast","-w","-t","10","stop"],{stdio:"ignore",timeout:15000});
    if(result.status === 0) pg.process = undefined;
  }
  await Promise.race([pg.stop().catch(() => {}),new Promise(r=>setTimeout(r,1500))]);
}
process.on("SIGINT", async () => { await stop(); process.exit(); });
process.on("SIGTERM", async () => { await stop(); process.exit(); });
try {
  console.log("Preparando Chico Boy. Tus datos se guardan en esta carpeta.");
  if(!existsSync(join(local,"database","PG_VERSION"))) await pg.initialise();
  await pg.start();
  const control = pg.getPgClient("postgres","127.0.0.1"); await control.connect();
  const exists = await control.query("SELECT 1 FROM pg_database WHERE datname = 'chicoboy'"); await control.end();
  if(!exists.rowCount) await pg.createDatabase("chicoboy");
  const client = pg.getPgClient("chicoboy","127.0.0.1"); await client.connect();
  try {
    await client.query('CREATE TABLE IF NOT EXISTS "_local_migrations" (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    for(const name of readdirSync(join(root,"prisma","migrations")).filter(n => /^\d/.test(n)).sort()) {
      const sql = readFileSync(join(root,"prisma","migrations",name,"migration.sql"),"utf8"); const checksum = createHash("sha256").update(sql).digest("hex");
      const record = await client.query('SELECT checksum FROM "_local_migrations" WHERE name=$1',[name]);
      if(record.rowCount) { if(record.rows[0].checksum !== checksum) throw new Error("Una migración aplicada cambió. Conserva los datos y solicita revisión."); continue; }
      await client.query("BEGIN");
      try { await client.query(sql); await client.query('INSERT INTO "_local_migrations" (name,checksum) VALUES ($1,$2)',[name,checksum]); await client.query("COMMIT"); }
      catch(error) { await client.query("ROLLBACK"); throw error; }
    }
  } finally { await client.end(); }
  // TS loader is installed by the wrapper before importing this file.
  const run = args => { const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: "inherit" }); if(result.status !== 0) throw new Error("No se pudo completar la preparación."); };
  run(["--import","tsx","prisma/seed.ts"]);
  db = new PrismaClient();
  await db.$transaction(async tx => {
    for(const key of ["catalog","inventory","orders","imports","sales","accounting"]) await tx.moduleSetting.update({ where: { key }, data: { enabled: true } });
    await tx.location.upsert({ where: { code: "MAIN" }, update: {}, create: { code: "MAIN", name: "Almacén principal", type: "WAREHOUSE", fulfillsCatalog: true, branchId: "main" } });
    const mainLocation = await tx.location.findUniqueOrThrow({ where: { code: "MAIN" } });
    await tx.cashRegister.upsert({ where: { code: "CAJA-01" }, update: {}, create: { id: "main", branchId: "main", locationId: mainLocation.id, code: "CAJA-01", name: "Caja principal" } });
    const role = await tx.role.findUniqueOrThrow({ where: { key: "SUPERADMIN" } });
    if(!await tx.userRole.count({ where: { roleId: role.id } })) {
      const user = await tx.user.create({ data: { name: "Administrador Chico Boy", email: config.adminEmail, roles: { create: { roleId: role.id } } } });
      await tx.account.create({ data: { userId: user.id, providerId: "credential", accountId: user.id, password: await hashPassword(config.adminPassword) } });
      await tx.auditEvent.create({ data: { actorId: user.id, action: "identity.local.bootstrap", entity: "User", entityId: user.id } });
    }
  });
  const accessPath = join(root,"ACCESO-LOCAL.txt");
  if(!existsSync(accessPath)) writeFileSync(accessPath, `CHICO BOY — ACCESO LOCAL\r\n\r\nCatálogo: http://localhost:${appPort}/catalogo\r\nAdministración: http://localhost:${appPort}/login\r\nCorreo: ${config.adminEmail}\r\nContraseña: ${config.adminPassword}\r\n\r\nGuarda este archivo de forma privada. No lo publiques ni lo compartas con el proyecto.\r\n`);
  const buildPath = join(root,".next-identidad","BUILD_ID");
  function latestSource(directory) { return Math.max(0,...readdirSync(directory,{withFileTypes:true}).filter(e=>e.name!=="generated").map(e=>e.isDirectory()?latestSource(join(directory,e.name)):statSync(join(directory,e.name)).mtimeMs)); }
  const stale = !existsSync(buildPath) || latestSource(join(root,"src")) > statSync(buildPath).mtimeMs || ["next.config.mjs","package.json","package-lock.json","prisma/schema.prisma"].some(name=>statSync(join(root,name)).mtimeMs > statSync(buildPath).mtimeMs);
  if(stale || process.env.LOCAL_REBUILD === "1") { console.log("Construyendo la aplicación. Esto puede tardar unos minutos la primera vez."); run(["node_modules/next/dist/bin/next","build","--webpack"]); }
  app = spawn(process.execPath,["node_modules/next/dist/bin/next","start","-p",String(appPort),"-H","127.0.0.1"], { cwd: root, env, stdio: "inherit" });
  let ready = false;
  for(let i=0;i<60;i++) { try { const response=await fetch(`http://localhost:${appPort}/api/health`); if(response.ok) { ready=true; break; } } catch {} await new Promise(r=>setTimeout(r,500)); }
  if(!ready) throw new Error("La aplicación no pudo iniciarse.");
  console.log(`\nLISTO: http://localhost:${appPort}/login\nTu correo y contraseña están en ACCESO-LOCAL.txt.\nMantén esta ventana abierta mientras usas Chico Boy. Ctrl+C para cerrar.\n`);
  if(process.env.LOCAL_NO_BROWSER !== "1" && process.platform === "win32") spawn("explorer.exe",[`http://localhost:${appPort}/login`], { stdio: "ignore" });
  if(process.env.LOCAL_CHECK === "1") {
    const origin = `http://localhost:${appPort}`;
    const response = await fetch(`${origin}/api/auth/sign-in/email`,{ method:"POST",headers:{ "Content-Type":"application/json",Origin:origin },body:JSON.stringify({ email:config.adminEmail,password:config.adminPassword }) });
    if(!response.ok) throw new Error("No se pudo comprobar el acceso inicial.");
    const cookie = response.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
    for(const path of ["/admin","/admin/catalogo","/admin/inventario","/admin/configuracion","/admin/pedidos","/catalogo","/carrito"]) { const page=await fetch(`${origin}${path}`,{ headers:{cookie} }); if(!page.ok) throw new Error(`Pantalla no disponible: ${path}`); console.log(`Verificado: ${path}`); }
    if(process.env.LOCAL_CHECK_SCRIPT) await (await import(pathToFileURL(resolve(process.env.LOCAL_CHECK_SCRIPT)).href)).run(origin,cookie,db);
    await stop(); process.exit(0);
  }
  await new Promise((ok,no)=> { app.on("exit",code => code === 0 ? ok() : no(new Error("El servidor se cerró."))); app.on("error",no); });
} catch(error) { console.error(error instanceof Error ? error.message : "No se pudo iniciar."); process.exitCode=1; }
finally { await stop(); }
