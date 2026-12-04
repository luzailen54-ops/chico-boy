INSERT INTO "Permission" (key) VALUES ('sales.discount.manual') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT id,'sales.discount.manual' FROM "Role" WHERE key IN ('ADMIN','SUPERADMIN','SUPERVISOR') ON CONFLICT DO NOTHING;
