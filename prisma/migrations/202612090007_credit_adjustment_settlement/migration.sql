CREATE TABLE "CreditAdjustmentSettlement" (
  "cancellationId" TEXT PRIMARY KEY REFERENCES "SaleCancellation"(id) ON DELETE RESTRICT,
  "customerId" TEXT NOT NULL REFERENCES "Customer"(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('REFUND','CUSTOMER_CREDIT')),
  amount DECIMAL(14,2) NOT NULL CHECK (amount>0),
  "treasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  reference TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((kind='REFUND' AND "treasuryAccountId" IS NOT NULL AND length(btrim(reference))>=3)
      OR (kind='CUSTOMER_CREDIT' AND "treasuryAccountId" IS NULL))
);
CREATE INDEX "CreditAdjustmentSettlement_customerId_kind_idx" ON "CreditAdjustmentSettlement"("customerId",kind);
CREATE TRIGGER credit_settlement_immutable BEFORE UPDATE OR DELETE ON "CreditAdjustmentSettlement"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();

ALTER TABLE "CreditCollection" ADD COLUMN "customerCreditId" TEXT REFERENCES "CreditAdjustmentSettlement"("cancellationId") ON DELETE RESTRICT;
ALTER TABLE "CreditCollection" DROP CONSTRAINT "CreditCollection_check";
ALTER TABLE "CreditCollection" ADD CHECK (num_nonnulls("sessionId","treasuryAccountId","customerCreditId")=1);
CREATE INDEX "CreditCollection_customerCreditId_idx" ON "CreditCollection"("customerCreditId");

CREATE OR REPLACE FUNCTION check_sale_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; c "SaleCancellation"; s "PosSale"; n INTEGER; v NUMERIC; collected NUMERIC; carried NUMERIC; settled NUMERIC;
BEGIN
 IF TG_TABLE_NAME='SaleCancellation' THEN target:=NEW.id;
 ELSIF TG_TABLE_NAME='PosSale' THEN SELECT id INTO target FROM "SaleCancellation" WHERE "saleId"=NEW."correctionOfId";
 ELSE target:=NEW."cancellationId"; END IF;
 IF target IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO c FROM "SaleCancellation" WHERE id=target;
 SELECT * INTO s FROM "PosSale" WHERE id=c."saleId";
 IF s."paymentMethod"<>'CREDIT' AND EXISTS (SELECT 1 FROM "CreditAdjustmentSettlement" WHERE "cancellationId"=c.id) THEN
   RAISE EXCEPTION 'El ajuste corresponde a una factura a crédito';
 END IF;
 IF c.total<>s.total OR c."costTotal"<>s."costTotal" OR c."paymentMethod"<>s."paymentMethod" THEN RAISE EXCEPTION 'La anulación debe revertir el total original'; END IF;
 SELECT COUNT(*),COALESCE(SUM(amount),0) INTO n,v FROM "SaleRefund" WHERE "cancellationId"=target;
 IF n<>(SELECT COUNT(*) FROM "PosPayment" WHERE "saleId"=s.id) OR v<>(CASE WHEN s."paymentMethod"='CREDIT' THEN 0 ELSE s.total END) THEN RAISE EXCEPTION 'Devolución incompleta'; END IF;
 IF EXISTS (SELECT 1 FROM "SaleRefund" r JOIN "PosPayment" p ON p.id=r."paymentId" WHERE r."cancellationId"=target AND (p."saleId"<>s.id OR r.amount<>p.amount OR r.method<>p.method OR r."bankId" IS DISTINCT FROM p."bankId" OR r."bankName" IS DISTINCT FROM p."bankName")) THEN RAISE EXCEPTION 'La devolución no corresponde al pago original'; END IF;
 SELECT COUNT(*),COALESCE(SUM("inventoryDelta"),0) INTO n,v FROM "SaleCancellationItem" WHERE "cancellationId"=target;
 IF n<>(SELECT COUNT(*) FROM "PosSaleItem" WHERE "saleId"=s.id) OR v<>c."inventoryDelta" THEN RAISE EXCEPTION 'Anulación de mercancía incompleta'; END IF;
 IF EXISTS(SELECT 1 FROM "SaleCancellationItem" i LEFT JOIN "PosSaleItem" p ON p."saleId"=s.id AND p."productId"=i."productId" WHERE i."cancellationId"=target AND (p.id IS NULL OR i.quantity<>p.quantity OR i."originalCost"<>p."costTotal" OR i."unitCost"<>p."unitCost" OR i."finalQuantity"<>i."previousQuantity"+CASE WHEN c.restock THEN i.quantity ELSE 0 END OR (NOT c.restock AND i."inventoryDelta"<>0))) THEN RAISE EXCEPTION 'La mercancía no corresponde a la factura original'; END IF;
 SELECT COUNT(*) INTO n FROM "PosSale" WHERE "correctionOfId"=s.id;
 IF (c.kind='CORRECTION' AND n<>1) OR (c.kind='VOID' AND n<>0) THEN RAISE EXCEPTION 'La corrección requiere una nueva factura vinculada'; END IF;
 IF s."paymentMethod"='CREDIT' THEN
   SELECT s."creditCarriedAmount"+COALESCE(SUM(amount),0) INTO collected FROM "CreditCollection" WHERE "saleId"=s.id;
   SELECT COALESCE(SUM(amount),0) INTO settled FROM "CreditAdjustmentSettlement" WHERE "cancellationId"=c.id AND "customerId"=s."customerId";
   SELECT COALESCE(SUM("creditCarriedAmount"),0) INTO carried FROM "PosSale" WHERE "correctionOfId"=s.id;
   IF collected<>carried+settled THEN RAISE EXCEPTION 'El importe abonado debe asignarse por completo'; END IF;
   IF c.kind='CORRECTION' AND NOT EXISTS (
     SELECT 1 FROM "PosSale" WHERE "correctionOfId"=s.id AND "paymentMethod"='CREDIT'
       AND "creditCarriedAmount"=LEAST(collected,total) AND "creditDueDate"=s."creditDueDate"
       AND (collected=0 OR "customerId"=s."customerId")
   ) THEN RAISE EXCEPTION 'La corrección debe conservar los abonos y el vencimiento'; END IF;
   RETURN NEW;
 END IF;
 SELECT cash_session_expected(c."sessionId") INTO v;
 IF v<0 THEN RAISE EXCEPTION 'Efectivo insuficiente para la devolución'; END IF;
 RETURN NEW;
END; $$;

CREATE CONSTRAINT TRIGGER credit_settlement_complete AFTER INSERT ON "CreditAdjustmentSettlement"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sale_cancellation();

CREATE FUNCTION validate_customer_credit_application() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE balance NUMERIC; holder TEXT; invoice "PosSale";
BEGIN
  IF NEW."customerCreditId" IS NULL THEN RETURN NEW; END IF;
  SELECT amount,"customerId" INTO balance,holder FROM "CreditAdjustmentSettlement"
    WHERE "cancellationId"=NEW."customerCreditId" AND kind='CUSTOMER_CREDIT' FOR UPDATE;
  SELECT * INTO invoice FROM "PosSale" WHERE id=NEW."saleId";
  IF holder IS NULL OR invoice."customerId" IS DISTINCT FROM holder OR invoice."paymentMethod"<>'CREDIT' THEN
    RAISE EXCEPTION 'El saldo a favor debe aplicarse a una factura a crédito del mismo cliente';
  END IF;
  IF NEW.amount+(SELECT COALESCE(SUM(amount),0) FROM "CreditCollection" WHERE "customerCreditId"=NEW."customerCreditId")>balance THEN
    RAISE EXCEPTION 'El importe supera el saldo a favor disponible';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER customer_credit_available BEFORE INSERT ON "CreditCollection"
  FOR EACH ROW EXECUTE FUNCTION validate_customer_credit_application();
