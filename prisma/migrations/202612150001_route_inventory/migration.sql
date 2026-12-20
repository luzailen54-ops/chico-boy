CREATE TABLE "SalesRoute" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  "markupPercent" DECIMAL(6,2) NOT NULL CHECK ("markupPercent" BETWEEN 0 AND 1000),
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE "RouteProduct" (
  "routeId" TEXT NOT NULL REFERENCES "SalesRoute"(id) ON DELETE RESTRICT,
  "productId" TEXT NOT NULL REFERENCES "Product"(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  "routePrice" DECIMAL(14,2) CHECK ("routePrice" > 0),
  PRIMARY KEY ("routeId","productId")
);
