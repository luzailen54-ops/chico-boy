INSERT INTO "Permission" ("key") VALUES ('sales.cancel') ON CONFLICT DO NOTHING;
DELETE FROM "RolePermission" WHERE "permissionKey"='sales.cancel' AND "roleId" IN (SELECT id FROM "Role" WHERE key NOT IN ('SUPERADMIN','ADMIN','SUPERVISOR'));
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT id,'sales.cancel' FROM "Role" WHERE key IN ('SUPERADMIN','ADMIN','SUPERVISOR') ON CONFLICT DO NOTHING;
