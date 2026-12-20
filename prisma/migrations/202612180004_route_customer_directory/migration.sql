CREATE TABLE "SalesRouteCustomer" (
  "routeId" TEXT NOT NULL REFERENCES "SalesRoute"(id) ON DELETE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"(id) ON DELETE CASCADE,
  PRIMARY KEY ("routeId","customerId")
);
CREATE INDEX "SalesRouteCustomer_customerId_idx" ON "SalesRouteCustomer"("customerId");

INSERT INTO "SalesRouteCustomer" ("routeId","customerId")
SELECT "routeId","customerId" FROM "RouteSale"
UNION
SELECT r.id,c.id FROM "AuditEvent" a
JOIN "SalesRoute" r ON r.id=a.metadata->>'routeId'
JOIN "Customer" c ON c.id=a."entityId"
WHERE a.action='routes.customer.create' AND a.entity='Customer'
ON CONFLICT DO NOTHING;
