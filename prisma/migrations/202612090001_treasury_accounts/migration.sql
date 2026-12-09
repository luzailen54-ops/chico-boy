CREATE TABLE "TreasuryAccount" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('VAULT','BANK','PETTY','IN_TRANSIT')),
  active BOOLEAN NOT NULL DEFAULT true,
  "pettyLimit" DECIMAL(14,2) CHECK ("pettyLimit" IS NULL OR ("pettyLimit" > 0 AND kind = 'PETTY'))
);

ALTER TABLE "SupplierPayment"
  ADD COLUMN "treasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  ADD CHECK ("treasuryAccountId" IS NULL OR "sessionId" IS NULL);

ALTER TABLE "SupplierPayment" DROP CONSTRAINT "SupplierPayment_check";
ALTER TABLE "SupplierPayment" ADD CONSTRAINT supplier_payment_cash_source
  CHECK (("method" <> 'CASH' AND "sessionId" IS NULL)
    OR ("method" = 'CASH' AND ("sessionId" IS NOT NULL OR "treasuryAccountId" IS NOT NULL)));

ALTER TABLE "CashSession"
  ADD COLUMN "retainedAmount" DECIMAL(14,2) CHECK ("retainedAmount" BETWEEN 0 AND "countedAmount"),
  ADD COLUMN "closingTreasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT;

ALTER TABLE "CashOpening"
  ADD COLUMN "treasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT;
