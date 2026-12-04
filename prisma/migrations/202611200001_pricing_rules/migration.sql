ALTER TABLE "Product" ADD COLUMN "wholesalePrice" DECIMAL(14,2), ADD COLUMN "maxRetailDiscount" DECIMAL(5,2), ADD COLUMN "maxWholesaleDiscount" DECIMAL(5,2), ADD COLUMN "allowManualPrice" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD CONSTRAINT "Product_pricing_limits" CHECK (("wholesalePrice" IS NULL OR "wholesalePrice">=0) AND ("maxRetailDiscount" IS NULL OR "maxRetailDiscount" BETWEEN 0 AND 100) AND ("maxWholesaleDiscount" IS NULL OR "maxWholesaleDiscount" BETWEEN 0 AND 100));
ALTER TABLE "Customer" ADD COLUMN "wholesale" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PosSale" ADD COLUMN "customerId" TEXT REFERENCES "Customer"("id") ON DELETE RESTRICT, ADD COLUMN "approvalId" TEXT UNIQUE;
ALTER TABLE "PosSaleItem" ADD COLUMN "priceMode" TEXT NOT NULL DEFAULT 'RETAIL', ADD COLUMN "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0, ADD COLUMN "lineDiscount" DECIMAL(14,2) NOT NULL DEFAULT 0;
CREATE TABLE "PriceApproval" ("id" TEXT PRIMARY KEY,"saleKey" TEXT NOT NULL,"requestedById" TEXT NOT NULL REFERENCES "User"("id"),"approvedById" TEXT REFERENCES "User"("id"),"locationId" TEXT NOT NULL REFERENCES "Location"("id"),"fingerprint" TEXT NOT NULL,"payload" JSONB NOT NULL,"reason" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'PENDING',"expiresAt" TIMESTAMP(3) NOT NULL,"usedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "PriceApproval_status_createdAt_idx" ON "PriceApproval"("status","createdAt");
CREATE INDEX "PriceApproval_saleKey_requestedById_idx" ON "PriceApproval"("saleKey","requestedById");
INSERT INTO "Permission" ("key") VALUES ('pricing.manage'),('customers.manage'),('sales.approve'),('sales.price.manual'),('sales.wholesale.override') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT r.id,p.key FROM "Role" r CROSS JOIN "Permission" p WHERE r.key IN ('ADMIN','SUPERADMIN') AND p.key IN ('pricing.manage','customers.manage','sales.approve','sales.price.manual','sales.wholesale.override') ON CONFLICT DO NOTHING;

ALTER TABLE "PosSaleItem" DROP CONSTRAINT "PosSaleItem_amounts";
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_amounts" CHECK ("quantity">0 AND "unitPrice">=0 AND "unitCost">=0 AND "lineDiscount">=0 AND "lineDiscount"<="quantity"*"unitPrice" AND "discountPercent" BETWEEN 0 AND 100 AND "lineTotal"="quantity"*"unitPrice"-"lineDiscount" AND "priceMode" IN ('RETAIL','WHOLESALE','MANUAL'));
