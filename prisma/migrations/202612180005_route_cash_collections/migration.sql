CREATE TABLE "RouteCollection" (
  id TEXT PRIMARY KEY,
  "saleId" TEXT NOT NULL REFERENCES "RouteSale"(id) ON DELETE RESTRICT,
  "receivedById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL CHECK (status IN ('APPLIED','REVIEW')),
  "receivedAt" TIMESTAMP(3) NOT NULL,
  "synchronizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reason TEXT,
  CHECK ((status = 'REVIEW') = (reason IS NOT NULL))
);
CREATE INDEX "RouteCollection_saleId_status_idx" ON "RouteCollection"("saleId",status);
CREATE TRIGGER route_collection_immutable BEFORE UPDATE OR DELETE ON "RouteCollection"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
