CREATE TABLE "RouteSale" (
  id TEXT PRIMARY KEY,
  number SERIAL NOT NULL UNIQUE,
  key TEXT NOT NULL UNIQUE,
  "requestHash" TEXT NOT NULL,
  "routeId" TEXT NOT NULL REFERENCES "SalesRoute"(id) ON DELETE RESTRICT,
  "sellerId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  "customerId" TEXT NOT NULL REFERENCES "Customer"(id) ON DELETE RESTRICT,
  "customerName" TEXT NOT NULL,
  items JSONB NOT NULL,
  total DECIMAL(14,2) NOT NULL CHECK (total > 0),
  paid DECIMAL(14,2) NOT NULL CHECK (paid BETWEEN 0 AND total),
  "paymentMethod" TEXT CHECK ("paymentMethod" IN ('CASH','TRANSFER')),
  "paymentReference" TEXT,
  "dueDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((paid = 0) = ("paymentMethod" IS NULL)),
  CHECK (("dueDate" IS NOT NULL) = (paid < total)),
  CHECK ("paymentMethod" IS DISTINCT FROM 'TRANSFER' OR length(btrim(COALESCE("paymentReference", ''))) > 0)
);
CREATE INDEX "RouteSale_routeId_createdAt_idx" ON "RouteSale"("routeId","createdAt");
CREATE INDEX "RouteSale_customerId_idx" ON "RouteSale"("customerId");
CREATE TRIGGER route_sale_immutable BEFORE UPDATE OR DELETE ON "RouteSale"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
