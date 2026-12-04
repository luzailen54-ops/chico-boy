ALTER TABLE "Product" ADD COLUMN "maxRetailDiscountAmount" DECIMAL(14,2), ADD COLUMN "maxWholesaleDiscountAmount" DECIMAL(14,2);
ALTER TABLE "Product" ADD CONSTRAINT "Product_discount_amount_limits" CHECK (("maxRetailDiscountAmount" IS NULL OR "maxRetailDiscountAmount">=0) AND ("maxWholesaleDiscountAmount" IS NULL OR "maxWholesaleDiscountAmount">=0));
ALTER TABLE "PosSaleItem" ADD COLUMN "discountType" TEXT NOT NULL DEFAULT 'PERCENT', ADD COLUMN "discountUnitAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_discount_kind" CHECK ("discountType" IN ('PERCENT','AMOUNT') AND "discountUnitAmount">=0);
CREATE TABLE "Bank" ("id" TEXT PRIMARY KEY,"name" TEXT NOT NULL UNIQUE,"active" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "PosPayment" ("id" TEXT PRIMARY KEY,"saleId" TEXT NOT NULL REFERENCES "PosSale"("id") ON DELETE RESTRICT,"method" TEXT NOT NULL,"bankId" TEXT REFERENCES "Bank"("id") ON DELETE RESTRICT,"bankName" TEXT,"amount" DECIMAL(14,2) NOT NULL,"tendered" DECIMAL(14,2) NOT NULL,"reference" TEXT NOT NULL DEFAULT '', CONSTRAINT "PosPayment_amounts" CHECK ("amount">0 AND "tendered">="amount" AND "method" IN ('CASH','CARD','TRANSFER') AND ("method"='CASH' OR "tendered"="amount")));
CREATE INDEX "PosPayment_saleId_idx" ON "PosPayment"("saleId");
CREATE INDEX "PosPayment_bankId_idx" ON "PosPayment"("bankId");
INSERT INTO "PosPayment" ("id","saleId","method","amount","tendered") SELECT 'legacy-'||"id","id","paymentMethod","total",CASE WHEN "paymentMethod"='CASH' THEN "tendered" ELSE "total" END FROM "PosSale";
ALTER TABLE "PosSale" DROP CONSTRAINT "PosSale_amounts";
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_amounts" CHECK ("total">0 AND "discount">=0 AND "subtotal"-"discount"="total" AND "costTotal">=0 AND "tendered"-"change"="total" AND "change">=0 AND "paymentMethod" IN ('CASH','CARD','TRANSFER','MIXED'));
CREATE TRIGGER pos_payment_immutable BEFORE UPDATE OR DELETE ON "PosPayment" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE FUNCTION pos_check_payments() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; expected NUMERIC; paid NUMERIC;
BEGIN
 IF TG_TABLE_NAME='PosSale' THEN target:=NEW.id; ELSE target:=NEW."saleId"; END IF;
 SELECT "total" INTO expected FROM "PosSale" WHERE id=target;
 SELECT COALESCE(SUM("amount"),0) INTO paid FROM "PosPayment" WHERE "saleId"=target;
 IF expected<>paid THEN RAISE EXCEPTION 'Los pagos deben cubrir exactamente el total'; END IF;
 RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER pos_payments_header AFTER INSERT ON "PosSale" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pos_check_payments();
CREATE CONSTRAINT TRIGGER pos_payments_lines AFTER INSERT ON "PosPayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pos_check_payments();
