ALTER TABLE "StockBalance" ADD COLUMN "averageCost" DECIMAL(14,4);
ALTER TABLE "Location" ADD COLUMN "branchId" TEXT;


-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "name" TEXT NOT NULL,
    "rnc" TEXT,
    "address" TEXT NOT NULL DEFAULT '',
    "currency" CHAR(3) NOT NULL DEFAULT 'DOP',

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL DEFAULT 'main',
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashRegister" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CashRegister_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashSession" (
    "id" TEXT NOT NULL,
    "registerId" TEXT NOT NULL,
    "openedById" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openingAmount" DECIMAL(14,2) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "countedAmount" DECIMAL(14,2),
    "expectedAmount" DECIMAL(14,2),
    "difference" DECIMAL(14,2),

    CONSTRAINT "CashSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosSale" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "customerName" TEXT NOT NULL DEFAULT 'Consumidor',
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "costTotal" DECIMAL(14,2) NOT NULL,
    "paymentMethod" TEXT NOT NULL,
    "tendered" DECIMAL(14,2) NOT NULL,
    "change" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosSale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosSaleItem" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "unitCost" DECIMAL(14,4) NOT NULL,
    "lineTotal" DECIMAL(14,2) NOT NULL,
    "costTotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "PosSaleItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceipt" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "supplier" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "GoodsReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoodsReceiptItem" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitCost" DECIMAL(14,4) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "GoodsReceiptItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "account" TEXT NOT NULL,
    "debit" DECIMAL(14,2) NOT NULL,
    "credit" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CashRegister_code_key" ON "CashRegister"("code");

-- CreateIndex
CREATE INDEX "CashSession_registerId_openedAt_idx" ON "CashSession"("registerId", "openedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PosSale_number_key" ON "PosSale"("number");

-- CreateIndex
CREATE UNIQUE INDEX "PosSale_key_key" ON "PosSale"("key");

-- CreateIndex
CREATE INDEX "PosSale_createdAt_idx" ON "PosSale"("createdAt");

-- CreateIndex
CREATE INDEX "PosSaleItem_productId_idx" ON "PosSaleItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceipt_number_key" ON "GoodsReceipt"("number");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsReceipt_key_key" ON "GoodsReceipt"("key");

-- CreateIndex
CREATE INDEX "GoodsReceipt_createdAt_idx" ON "GoodsReceipt"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_sourceKey_key" ON "JournalEntry"("sourceKey");

-- CreateIndex
CREATE INDEX "JournalLine_account_idx" ON "JournalLine"("account");

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashRegister" ADD CONSTRAINT "CashRegister_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_registerId_fkey" FOREIGN KEY ("registerId") REFERENCES "CashRegister"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CashSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "PosSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceiptItem" ADD CONSTRAINT "GoodsReceiptItem_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "GoodsReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Location" ADD CONSTRAINT "Location_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "CashSession_one_open_register" ON "CashSession" ("registerId") WHERE "closedAt" IS NULL;
CREATE UNIQUE INDEX "CashSession_one_open_user" ON "CashSession" ("openedById") WHERE "closedAt" IS NULL;
ALTER TABLE "CashRegister" ADD CONSTRAINT "CashRegister_location_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT;
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_user_fkey" FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE RESTRICT;
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_actor_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT;
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_product_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT;
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_location_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT;
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_actor_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT;
ALTER TABLE "GoodsReceiptItem" ADD CONSTRAINT "GoodsReceiptItem_product_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT;
ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_nonnegative_cost" CHECK ("averageCost" IS NULL OR "averageCost" >= 0);
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_amounts" CHECK ("total" > 0 AND "discount" >= 0 AND "subtotal" - "discount" = "total" AND "costTotal" >= 0 AND "tendered" - "change" = "total" AND "change" >= 0 AND "paymentMethod" IN ('CASH','CARD','TRANSFER'));
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_amounts" CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND "unitCost" >= 0 AND "lineTotal" = "quantity" * "unitPrice");
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_one_side" CHECK ("debit" >= 0 AND "credit" >= 0 AND ("debit" = 0 OR "credit" = 0));
INSERT INTO "Company" ("id","name") SELECT 'main',"businessName" FROM "SiteSettings" WHERE "id"='main';
INSERT INTO "Company" ("id","name") VALUES ('main','Mi negocio') ON CONFLICT DO NOTHING;
INSERT INTO "Branch" ("id","companyId","code","name") VALUES ('main','main','MAIN','Sucursal principal');
UPDATE "Location" SET "branchId"='main';
INSERT INTO "CashRegister" ("id","branchId","code","name","locationId") SELECT 'main','main','CAJA-01','Caja principal',"id" FROM "Location" WHERE "code"='MAIN';
INSERT INTO "Permission" ("key") VALUES ('sales.use'),('sales.read'),('reports.read'),('accounting.read') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT r."id", p."key" FROM "Role" r CROSS JOIN "Permission" p WHERE r."key" IN ('ADMIN','SUPERADMIN') AND p."key" IN ('sales.use','sales.read','reports.read','accounting.read') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT "id",'sales.use' FROM "Role" WHERE "key"='CASHIER' ON CONFLICT DO NOTHING;
INSERT INTO "ModuleSetting" ("key","enabled","updatedAt") VALUES ('sales',true,CURRENT_TIMESTAMP),('accounting',true,CURRENT_TIMESTAMP) ON CONFLICT ("key") DO UPDATE SET "enabled"=true,"updatedAt"=CURRENT_TIMESTAMP;

-- New posted records are append-only. Corrections require future reversal documents.
CREATE FUNCTION pos_posted_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'El documento contabilizado es inmutable'; END; $$;
CREATE TRIGGER pos_sale_immutable BEFORE UPDATE OR DELETE ON "PosSale" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER pos_sale_item_immutable BEFORE UPDATE OR DELETE ON "PosSaleItem" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER goods_receipt_immutable BEFORE UPDATE OR DELETE ON "GoodsReceipt" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER goods_receipt_item_immutable BEFORE UPDATE OR DELETE ON "GoodsReceiptItem" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER journal_entry_immutable BEFORE UPDATE OR DELETE ON "JournalEntry" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER journal_line_immutable BEFORE UPDATE OR DELETE ON "JournalLine" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE FUNCTION pos_check_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; difference NUMERIC; count_lines INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'JournalEntry' THEN target := NEW.id; ELSE target := NEW."entryId"; END IF;
  SELECT COALESCE(SUM("debit" - "credit"),0), COUNT(*) INTO difference,count_lines FROM "JournalLine" WHERE "entryId"=target;
  IF difference <> 0 OR count_lines < 2 THEN RAISE EXCEPTION 'El asiento debe estar completo y balanceado'; END IF;
  RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER journal_balanced_header AFTER INSERT ON "JournalEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pos_check_balanced();
CREATE CONSTRAINT TRIGGER journal_balanced_lines AFTER INSERT ON "JournalLine" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pos_check_balanced();
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_amounts" CHECK ("openingAmount" >= 0 AND ("countedAmount" IS NULL OR "countedAmount" >= 0));
ALTER TABLE "GoodsReceiptItem" ADD CONSTRAINT "GoodsReceiptItem_amounts" CHECK ("quantity">0 AND "unitCost">=0 AND "total">=0);

CREATE UNIQUE INDEX "GoodsReceipt_supplier_reference_unique" ON "GoodsReceipt" ("locationId", lower(btrim("supplier")), lower(btrim("reference")));
