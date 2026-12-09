CREATE TABLE "CashBankDeposit" (
  "sessionId" TEXT PRIMARY KEY REFERENCES "CashSession"(id) ON DELETE RESTRICT,
  "transitId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  "bankId" TEXT NOT NULL REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  responsible TEXT NOT NULL CHECK (length(btrim(responsible)) > 0),
  reference TEXT,
  "confirmedAt" TIMESTAMP(3),
  "confirmedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("bankId", reference),
  CHECK (("confirmedAt" IS NULL AND "confirmedById" IS NULL AND reference IS NULL AND "transitId" IS NOT NULL)
      OR ("confirmedAt" IS NOT NULL AND "confirmedById" IS NOT NULL AND length(btrim(reference)) >= 3 AND reference IS NOT NULL))
);

CREATE TABLE "TreasuryExpense" (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  "accountId" TEXT NOT NULL REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  reference TEXT NOT NULL,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  "expenseDate" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT NOT NULL
);
CREATE TRIGGER treasury_expense_immutable BEFORE UPDATE OR DELETE ON "TreasuryExpense"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
