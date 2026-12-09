ALTER TABLE "PosSale" ADD COLUMN "creditDueDate" DATE;
ALTER TABLE "PosSale" DROP CONSTRAINT "PosSale_amounts";
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_amounts"
  CHECK (total > 0 AND discount >= 0 AND subtotal - discount = total AND "costTotal" >= 0
    AND (("paymentMethod" IN ('CASH','CARD','TRANSFER','MIXED') AND tendered - change = total AND change >= 0 AND "creditDueDate" IS NULL)
      OR ("paymentMethod" = 'CREDIT' AND tendered = 0 AND change = 0 AND "customerId" IS NOT NULL AND "creditDueDate" IS NOT NULL)));

CREATE OR REPLACE FUNCTION pos_check_payments() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; expected NUMERIC; paid NUMERIC;
BEGIN
 IF TG_TABLE_NAME='PosSale' THEN target:=NEW.id; ELSE target:=NEW."saleId"; END IF;
 SELECT CASE WHEN "paymentMethod"='CREDIT' THEN 0 ELSE total END INTO expected FROM "PosSale" WHERE id=target;
 SELECT COALESCE(SUM(amount),0) INTO paid FROM "PosPayment" WHERE "saleId"=target;
 IF expected<>paid THEN RAISE EXCEPTION 'Los pagos deben cubrir exactamente el total exigible'; END IF;
 RETURN NEW;
END;
$$;

CREATE TABLE "CreditCollection" (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  "saleId" TEXT NOT NULL REFERENCES "PosSale"(id) ON DELETE RESTRICT,
  "sessionId" TEXT REFERENCES "CashSession"(id) ON DELETE RESTRICT,
  "treasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  reference TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL,
  CHECK (("sessionId" IS NULL) <> ("treasuryAccountId" IS NULL))
);
CREATE INDEX "CreditCollection_saleId_idx" ON "CreditCollection"("saleId");
CREATE INDEX "CreditCollection_sessionId_idx" ON "CreditCollection"("sessionId");
CREATE TRIGGER credit_collection_immutable BEFORE UPDATE OR DELETE ON "CreditCollection"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();

ALTER FUNCTION cash_session_expected(TEXT) RENAME TO cash_session_expected_before_credit;
CREATE FUNCTION cash_session_expected(target TEXT) RETURNS NUMERIC LANGUAGE sql AS $$
  SELECT cash_session_expected_before_credit(target)
    + COALESCE((SELECT SUM(amount) FROM "CreditCollection" WHERE "sessionId"=target),0)
$$;
