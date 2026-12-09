ALTER TABLE "GoodsReceipt" ADD COLUMN "paymentTerms" TEXT NOT NULL DEFAULT 'CREDIT'
  CHECK ("paymentTerms" IN ('CREDIT', 'IMMEDIATE')),
  ADD COLUMN "dueDate" DATE,
  ADD CHECK ("paymentTerms" = 'CREDIT' OR "dueDate" IS NULL);

CREATE TABLE "SupplierPayment" (
  "id" TEXT PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "receiptId" TEXT NOT NULL REFERENCES "GoodsReceipt"(id) ON DELETE RESTRICT,
  "sessionId" TEXT REFERENCES "CashSession"(id) ON DELETE RESTRICT,
  "method" TEXT NOT NULL CHECK ("method" IN ('CASH', 'CARD', 'TRANSFER')),
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  "reference" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("method" = 'CASH') = ("sessionId" IS NOT NULL)),
  CHECK ("method" = 'CASH' OR length(btrim("reference")) > 0)
);

CREATE INDEX "SupplierPayment_receiptId_idx" ON "SupplierPayment"("receiptId");
CREATE INDEX "SupplierPayment_sessionId_idx" ON "SupplierPayment"("sessionId");
CREATE TRIGGER supplier_payment_immutable BEFORE UPDATE OR DELETE ON "SupplierPayment"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();

CREATE OR REPLACE FUNCTION cash_session_expected(target TEXT) RETURNS NUMERIC LANGUAGE sql AS $$
  SELECT x."openingAmount"
    + COALESCE((SELECT sum(p.amount) FROM "PosPayment" p JOIN "PosSale" s ON s.id=p."saleId" WHERE s."sessionId"=x.id AND p.method='CASH' AND NOT p."fromLayaway"),0)
    + COALESCE((SELECT sum(p.amount) FROM "LayawayPayment" p WHERE p."sessionId"=x.id AND p.method='CASH'),0)
    - COALESCE((SELECT sum(r.amount) FROM "SaleRefund" r JOIN "SaleCancellation" c ON c.id=r."cancellationId" WHERE c."sessionId"=x.id AND r.method='CASH'),0)
    - COALESCE((SELECT sum(r.amount) FROM "LayawayRefund" r JOIN "CommercialCancellation" c ON c.id=r."cancellationId" WHERE c."sessionId"=x.id AND r.method='CASH'),0)
    - COALESCE((SELECT sum(p.amount) FROM "SupplierPayment" p WHERE p."sessionId"=x.id AND p.method='CASH'),0)
  FROM "CashSession" x WHERE x.id=target
$$;
