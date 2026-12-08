ALTER TABLE "PosSale"
    ADD COLUMN "shippingAmount" DECIMAL(14,2),
    ADD COLUMN "repairAmount" DECIMAL(14,2),
    ADD CONSTRAINT "PosSale_shippingAmount_nonnegative" CHECK ("shippingAmount" >= 0),
    ADD CONSTRAINT "PosSale_repairAmount_nonnegative" CHECK ("repairAmount" >= 0);
