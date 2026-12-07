CREATE TABLE "CashOpening" (
  "id" TEXT NOT NULL,
  "cashierId" TEXT NOT NULL,
  "registerId" TEXT NOT NULL,
  "openingAmount" DECIMAL(14,2) NOT NULL,
  "reportedAmount" DECIMAL(14,2),
  "revision" TEXT NOT NULL,
  CONSTRAINT "CashOpening_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CashOpening_cashierId_fkey" FOREIGN KEY ("cashierId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CashOpening_registerId_fkey" FOREIGN KEY ("registerId") REFERENCES "CashRegister"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CashOpening_cashierId_key" ON "CashOpening"("cashierId");
CREATE UNIQUE INDEX "CashOpening_registerId_key" ON "CashOpening"("registerId");
