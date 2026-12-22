CREATE TABLE "Supplier" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  "nameKey" TEXT NOT NULL UNIQUE,
  phone TEXT,
  email TEXT,
  rnc TEXT
);
INSERT INTO "Supplier" (id,name,"nameKey")
SELECT DISTINCT ON (catalog_product_name_key(supplier)) gen_random_uuid()::text, trim(supplier), catalog_product_name_key(supplier)
FROM "GoodsReceipt" WHERE trim(supplier)<>''
ORDER BY catalog_product_name_key(supplier),"createdAt" DESC,number DESC;
ALTER TABLE "GoodsReceipt" ADD COLUMN "supplierId" TEXT REFERENCES "Supplier"(id) ON DELETE RESTRICT;
CREATE INDEX "GoodsReceipt_supplierId_idx" ON "GoodsReceipt"("supplierId");
