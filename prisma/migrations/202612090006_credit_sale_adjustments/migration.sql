ALTER TABLE "PosSale" ADD COLUMN "creditCarriedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0
  CHECK ("creditCarriedAmount" BETWEEN 0 AND total AND ("creditCarriedAmount"=0 OR ("paymentMethod"='CREDIT' AND "correctionOfId" IS NOT NULL)));
ALTER TABLE "SaleCancellation" DROP CONSTRAINT "SaleCancellation_paymentMethod_check";
ALTER TABLE "SaleCancellation" ADD CHECK ("paymentMethod" IN ('CASH','CARD','TRANSFER','MIXED','CREDIT'));

CREATE OR REPLACE FUNCTION validate_cancellation_session() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  session "CashSession";
  original_register "CashRegister";
  refund_register "CashRegister";
BEGIN
  IF NEW."paymentMethod" = 'CREDIT' AND NEW.kind = 'VOID' THEN
    IF NOT EXISTS (SELECT 1 FROM "PosSale" WHERE id=NEW."saleId" AND "sessionId"=NEW."sessionId" AND "paymentMethod"='CREDIT') THEN
      RAISE EXCEPTION 'Sesión original de crédito no válida';
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO session FROM "CashSession" WHERE id = NEW."sessionId" FOR UPDATE;
  IF session.id IS NULL OR session."closedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'La devolución requiere una caja abierta';
  END IF;
  IF session."openedById" <> NEW."createdById" AND NEW.kind <> 'CORRECTION' THEN
    RAISE EXCEPTION 'La devolución requiere una caja propia abierta';
  END IF;

  SELECT r.* INTO original_register
  FROM "PosSale" s
  JOIN "CashSession" c ON c.id = s."sessionId"
  JOIN "CashRegister" r ON r.id = c."registerId"
  WHERE s.id = NEW."saleId";
  SELECT * INTO refund_register FROM "CashRegister" WHERE id = session."registerId";

  IF original_register."branchId" IS DISTINCT FROM refund_register."branchId" THEN
    RAISE EXCEPTION 'Sucursal de devolución no válida';
  END IF;
  IF session."openedById" <> NEW."createdById"
      AND original_register."locationId" IS DISTINCT FROM refund_register."locationId" THEN
    RAISE EXCEPTION 'Para corregir en la caja de otro usuario, elige una del mismo almacén de la factura';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION check_sale_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; c "SaleCancellation"; s "PosSale"; n INTEGER; v NUMERIC; collected NUMERIC;
BEGIN
 IF TG_TABLE_NAME='SaleCancellation' THEN target:=NEW.id;
 ELSIF TG_TABLE_NAME='PosSale' THEN SELECT id INTO target FROM "SaleCancellation" WHERE "saleId"=NEW."correctionOfId";
 ELSE target:=NEW."cancellationId"; END IF;
 IF target IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO c FROM "SaleCancellation" WHERE id=target;
 SELECT * INTO s FROM "PosSale" WHERE id=c."saleId";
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
   IF c.kind='VOID' AND collected<>0 THEN RAISE EXCEPTION 'Hay abonos por resolver'; END IF;
   IF c.kind='CORRECTION' AND NOT EXISTS (
     SELECT 1 FROM "PosSale" WHERE "correctionOfId"=s.id AND "paymentMethod"='CREDIT'
       AND "creditCarriedAmount"=collected AND "creditDueDate"=s."creditDueDate"
       AND (collected=0 OR "customerId"=s."customerId")
   ) THEN RAISE EXCEPTION 'La corrección debe conservar los abonos y el vencimiento'; END IF;
   RETURN NEW;
 END IF;
 SELECT cash_session_expected(c."sessionId") INTO v;
 IF v<0 THEN RAISE EXCEPTION 'Efectivo insuficiente para la devolución'; END IF;
 RETURN NEW;
END; $$;
