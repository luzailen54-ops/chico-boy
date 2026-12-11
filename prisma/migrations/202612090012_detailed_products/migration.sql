ALTER TABLE "Product" ADD COLUMN "detailedFromId" TEXT REFERENCES "Product"(id) ON DELETE RESTRICT;
ALTER TABLE "Product" ADD CHECK ("detailedFromId" IS DISTINCT FROM id);
CREATE UNIQUE INDEX "Product_detailedFromId_key" ON "Product"("detailedFromId");
