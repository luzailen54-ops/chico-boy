ALTER TABLE "PosSale"
    ADD COLUMN "receiptCustomerPhone" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "receiptNote" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "receiptEditedAt" TIMESTAMP(3);

ALTER TABLE "CompanyBranding"
    ADD COLUMN "receiptAlignment" TEXT NOT NULL DEFAULT 'left',
    ADD COLUMN "receiptFont" TEXT NOT NULL DEFAULT 'system';
