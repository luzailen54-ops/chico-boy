CREATE TABLE "SalesRouteAccess" (
  "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "routeId" TEXT NOT NULL REFERENCES "SalesRoute"(id) ON DELETE CASCADE,
  PRIMARY KEY ("userId","routeId")
);
CREATE INDEX "SalesRouteAccess_routeId_idx" ON "SalesRouteAccess"("routeId");

INSERT INTO "Permission" (key)
VALUES ('admin.access'), ('routes.use'), ('routes.manage')
ON CONFLICT DO NOTHING;

INSERT INTO "Role" (id, key, name)
VALUES ('role-route-seller', 'ROUTE_SELLER', 'Vendedor de ruta')
ON CONFLICT (key) DO NOTHING;

DELETE FROM "RolePermission" p USING "Role" r
WHERE p."roleId" = r.id AND r.key = 'ROUTE_SELLER'
  AND p."permissionKey" IN ('catalog.read', 'inventory.read');

INSERT INTO "RolePermission" ("roleId","permissionKey")
SELECT id, 'admin.access' FROM "Role" WHERE key = 'ROUTE_SELLER'
UNION ALL
SELECT id, 'routes.use' FROM "Role" WHERE key IN ('SUPERADMIN','ADMIN','ROUTE_SELLER')
UNION ALL
SELECT id, 'routes.manage' FROM "Role" WHERE key IN ('SUPERADMIN','ADMIN')
ON CONFLICT DO NOTHING;
