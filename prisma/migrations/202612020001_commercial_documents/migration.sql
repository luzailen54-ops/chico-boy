CREATE TABLE "CommercialDocument" (id TEXT PRIMARY KEY,number SERIAL UNIQUE NOT NULL,key TEXT UNIQUE NOT NULL,"requestHash" TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('QUOTE','LAYAWAY')),status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','FULFILLED','CANCELLED','CONVERTED')),"locationId" TEXT NOT NULL REFERENCES "Location"(id) ON DELETE RESTRICT,"createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,"customerId" TEXT REFERENCES "Customer"(id) ON DELETE RESTRICT,"customerName" TEXT NOT NULL,"customerPhone" TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"dueAt" TIMESTAMP(3) NOT NULL,items JSONB NOT NULL,schedule JSONB NOT NULL,subtotal DECIMAL(14,2) NOT NULL,discount DECIMAL(14,2) NOT NULL,total DECIMAL(14,2) NOT NULL,"initialDeposit" DECIMAL(14,2) NOT NULL DEFAULT 0,"sourceId" TEXT UNIQUE REFERENCES "CommercialDocument"(id) ON DELETE RESTRICT,CHECK(total>0 AND subtotal>=total AND discount=subtotal-total AND "initialDeposit" BETWEEN 0 AND total),CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 100 AND jsonb_typeof(schedule)='array'),CHECK(kind<>'LAYAWAY' OR ("customerId" IS NOT NULL AND "initialDeposit">0)));
CREATE INDEX "CommercialDocument_locationId_createdAt_idx" ON "CommercialDocument"("locationId","createdAt");
ALTER TABLE "Reservation" ADD COLUMN "commercialDocumentId" TEXT REFERENCES "CommercialDocument"(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX "Reservation_commercial_product" ON "Reservation"("commercialDocumentId","productId") WHERE "commercialDocumentId" IS NOT NULL;
ALTER TABLE "PosSale" ADD COLUMN "commercialDocumentId" TEXT UNIQUE REFERENCES "CommercialDocument"(id) ON DELETE RESTRICT;
ALTER TABLE "PosPayment" ADD COLUMN "fromLayaway" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "LayawayPayment" (id TEXT PRIMARY KEY,number SERIAL UNIQUE NOT NULL,key TEXT UNIQUE NOT NULL,"requestHash" TEXT NOT NULL,"documentId" TEXT NOT NULL REFERENCES "CommercialDocument"(id) ON DELETE RESTRICT,"sessionId" TEXT NOT NULL REFERENCES "CashSession"(id) ON DELETE RESTRICT,"createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,method TEXT NOT NULL CHECK(method IN ('CASH','CARD','TRANSFER')),amount DECIMAL(14,2) NOT NULL CHECK(amount>0),tendered DECIMAL(14,2) NOT NULL,change DECIMAL(14,2) NOT NULL,"balanceAfter" DECIMAL(14,2) NOT NULL CHECK("balanceAfter">=0),"bankId" TEXT REFERENCES "Bank"(id) ON DELETE RESTRICT,"bankName" TEXT,reference TEXT NOT NULL DEFAULT '',CHECK(tendered>=amount AND change=tendered-amount AND (method='CASH' OR change=0)),CHECK(method<>'TRANSFER' OR "bankId" IS NOT NULL));
CREATE INDEX "LayawayPayment_documentId_createdAt_idx" ON "LayawayPayment"("documentId","createdAt");
CREATE INDEX "LayawayPayment_sessionId_idx" ON "LayawayPayment"("sessionId");
CREATE TABLE "CommercialCancellation" (id TEXT PRIMARY KEY,number SERIAL UNIQUE NOT NULL,key TEXT UNIQUE NOT NULL,"documentId" TEXT UNIQUE NOT NULL REFERENCES "CommercialDocument"(id) ON DELETE RESTRICT,"sessionId" TEXT REFERENCES "CashSession"(id) ON DELETE RESTRICT,"createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,reason TEXT NOT NULL CHECK(length(btrim(reason)) BETWEEN 5 AND 300));
CREATE TABLE "LayawayRefund" (id TEXT PRIMARY KEY,"paymentId" TEXT UNIQUE NOT NULL REFERENCES "LayawayPayment"(id) ON DELETE RESTRICT,"cancellationId" TEXT NOT NULL REFERENCES "CommercialCancellation"(id) ON DELETE RESTRICT,method TEXT NOT NULL CHECK(method IN ('CASH','CARD','TRANSFER')),amount DECIMAL(14,2) NOT NULL CHECK(amount>0),"bankId" TEXT,"bankName" TEXT,reference TEXT NOT NULL DEFAULT '');
CREATE TRIGGER advance_immutable BEFORE UPDATE OR DELETE ON "LayawayPayment" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER advance_refund_immutable BEFORE UPDATE OR DELETE ON "LayawayRefund" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER commercial_cancel_immutable BEFORE UPDATE OR DELETE ON "CommercialCancellation" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE FUNCTION commercial_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'No se eliminan documentos comerciales'; END IF;
 IF OLD.status<>'OPEN' OR NEW.status='OPEN' OR (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') THEN RAISE EXCEPTION 'La ficha comercial es inmutable; solo admite transición de estado'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER commercial_guard BEFORE UPDATE OR DELETE ON "CommercialDocument" FOR EACH ROW EXECUTE FUNCTION commercial_immutable();
CREATE FUNCTION cash_session_expected(target TEXT) RETURNS NUMERIC LANGUAGE sql AS $$ SELECT x."openingAmount"+COALESCE((SELECT sum(p.amount) FROM "PosPayment" p JOIN "PosSale" s ON s.id=p."saleId" WHERE s."sessionId"=x.id AND p.method='CASH' AND NOT p."fromLayaway"),0)+COALESCE((SELECT sum(p.amount) FROM "LayawayPayment" p WHERE p."sessionId"=x.id AND p.method='CASH'),0)-COALESCE((SELECT sum(r.amount) FROM "SaleRefund" r JOIN "SaleCancellation" c ON c.id=r."cancellationId" WHERE c."sessionId"=x.id AND r.method='CASH'),0)-COALESCE((SELECT sum(r.amount) FROM "LayawayRefund" r JOIN "CommercialCancellation" c ON c.id=r."cancellationId" WHERE c."sessionId"=x.id AND r.method='CASH'),0) FROM "CashSession" x WHERE x.id=target $$;
CREATE FUNCTION validate_advance() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE x "CashSession"; d "CommercialDocument"; own_branch TEXT; target_branch TEXT; BEGIN
 SELECT * INTO x FROM "CashSession" WHERE id=NEW."sessionId" FOR UPDATE; SELECT * INTO d FROM "CommercialDocument" WHERE id=NEW."documentId" FOR UPDATE;
 SELECT "branchId" INTO own_branch FROM "CashRegister" WHERE id=x."registerId"; SELECT "branchId" INTO target_branch FROM "Location" WHERE id=d."locationId";
 IF x.id IS NULL OR x."closedAt" IS NOT NULL OR x."openedById"<>NEW."createdById" OR d.kind<>'LAYAWAY' OR d.status<>'OPEN' OR own_branch IS DISTINCT FROM target_branch THEN RAISE EXCEPTION 'El anticipo requiere apartado vigente y caja propia de su sucursal'; END IF;
 IF COALESCE((SELECT sum(amount) FROM "LayawayPayment" WHERE "documentId"=d.id),0)+NEW.amount>d.total THEN RAISE EXCEPTION 'El anticipo supera el saldo'; END IF;
 IF NEW."balanceAfter"<>d.total-COALESCE((SELECT sum(amount) FROM "LayawayPayment" WHERE "documentId"=d.id),0)-NEW.amount THEN RAISE EXCEPTION 'Saldo del abono incorrecto'; END IF;RETURN NEW;END; $$;
CREATE TRIGGER advance_valid BEFORE INSERT ON "LayawayPayment" FOR EACH ROW EXECUTE FUNCTION validate_advance();

CREATE OR REPLACE FUNCTION check_sale_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; c "SaleCancellation"; s "PosSale"; n INTEGER; v NUMERIC;
BEGIN
 IF TG_TABLE_NAME='SaleCancellation' THEN target:=NEW.id;
 ELSIF TG_TABLE_NAME='PosSale' THEN SELECT id INTO target FROM "SaleCancellation" WHERE "saleId"=NEW."correctionOfId";
 ELSE target:=NEW."cancellationId"; END IF;
 IF target IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO c FROM "SaleCancellation" WHERE id=target;
 SELECT * INTO s FROM "PosSale" WHERE id=c."saleId";
 IF c.total<>s.total OR c."costTotal"<>s."costTotal" OR c."paymentMethod"<>s."paymentMethod" THEN RAISE EXCEPTION 'La anulación debe revertir el total original'; END IF;
 SELECT COUNT(*),COALESCE(SUM(amount),0) INTO n,v FROM "SaleRefund" WHERE "cancellationId"=target;
 IF n<>(SELECT COUNT(*) FROM "PosPayment" WHERE "saleId"=s.id) OR v<>s.total THEN RAISE EXCEPTION 'Devolución incompleta'; END IF;
 IF EXISTS (SELECT 1 FROM "SaleRefund" r JOIN "PosPayment" p ON p.id=r."paymentId" WHERE r."cancellationId"=target AND (p."saleId"<>s.id OR r.amount<>p.amount OR r.method<>p.method OR r."bankId" IS DISTINCT FROM p."bankId" OR r."bankName" IS DISTINCT FROM p."bankName")) THEN RAISE EXCEPTION 'La devolución no corresponde al pago original'; END IF;
 SELECT COUNT(*),COALESCE(SUM("inventoryDelta"),0) INTO n,v FROM "SaleCancellationItem" WHERE "cancellationId"=target;
 IF n<>(SELECT COUNT(*) FROM "PosSaleItem" WHERE "saleId"=s.id) OR v<>c."inventoryDelta" THEN RAISE EXCEPTION 'Anulación de mercancía incompleta'; END IF;
 IF EXISTS(SELECT 1 FROM "SaleCancellationItem" i LEFT JOIN "PosSaleItem" p ON p."saleId"=s.id AND p."productId"=i."productId" WHERE i."cancellationId"=target AND (p.id IS NULL OR i.quantity<>p.quantity OR i."originalCost"<>p."costTotal" OR i."unitCost"<>p."unitCost" OR i."finalQuantity"<>i."previousQuantity"+CASE WHEN c.restock THEN i.quantity ELSE 0 END OR (NOT c.restock AND i."inventoryDelta"<>0))) THEN RAISE EXCEPTION 'La mercancía no corresponde a la factura original'; END IF;
 SELECT COUNT(*) INTO n FROM "PosSale" WHERE "correctionOfId"=s.id;
 IF (c.kind='CORRECTION' AND n<>1) OR (c.kind='VOID' AND n<>0) THEN RAISE EXCEPTION 'La corrección requiere una nueva factura vinculada'; END IF;
 SELECT cash_session_expected(c."sessionId") INTO v;
 IF v<0 THEN RAISE EXCEPTION 'Efectivo insuficiente para la devolución'; END IF;
 RETURN NEW;
END; $$;

CREATE FUNCTION validate_commercial_complete() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; d "CommercialDocument"; paid NUMERIC; n INTEGER; qty INTEGER; s "PosSale"; c "CommercialCancellation";
BEGIN
 IF TG_TABLE_NAME='CommercialDocument' THEN target:=NEW.id;
 ELSIF TG_TABLE_NAME='Reservation' THEN target:=NEW."commercialDocumentId";
 ELSIF TG_TABLE_NAME='PosSale' THEN target:=NEW."commercialDocumentId";
 ELSIF TG_TABLE_NAME='LayawayRefund' THEN SELECT "documentId" INTO target FROM "CommercialCancellation" WHERE id=NEW."cancellationId";
 ELSE target:=NEW."documentId"; END IF;
 IF target IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO d FROM "CommercialDocument" WHERE id=target;
 IF (SELECT sum((i->>'lineTotal')::numeric) FROM jsonb_array_elements(d.items) i)<>d.total OR (SELECT sum((i->>'subtotal')::numeric) FROM jsonb_array_elements(d.items) i)<>d.subtotal OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.items) i WHERE (i->>'quantity')::integer<=0 OR (i->>'unitPrice')::numeric<0 OR (i->>'lineTotal')::numeric<=(0) OR (i->>'subtotal')::numeric<>(i->>'unitPrice')::numeric*(i->>'quantity')::integer OR (i->>'lineTotal')::numeric<>(i->>'subtotal')::numeric-(i->>'lineDiscount')::numeric OR NOT EXISTS(SELECT 1 FROM "Product" p WHERE p.id=i->>'productId')) OR (SELECT count(DISTINCT i->>'productId') FROM jsonb_array_elements(d.items) i)<>jsonb_array_length(d.items) THEN RAISE EXCEPTION 'Líneas comerciales incompletas'; END IF;
 SELECT coalesce(sum(amount),0) INTO paid FROM "LayawayPayment" WHERE "documentId"=d.id;
 IF d.kind='QUOTE' AND (paid<>0 OR d."initialDeposit"<>0 OR EXISTS(SELECT 1 FROM "Reservation" WHERE "commercialDocumentId"=d.id)) THEN RAISE EXCEPTION 'Una cotización no recibe dinero ni reserva inventario'; END IF;
 IF d.kind='LAYAWAY' THEN
  IF paid>d.total OR paid<d."initialDeposit" OR coalesce((SELECT sum((i->>'amount')::numeric) FROM jsonb_array_elements(d.schedule) i),0)<>d.total-d."initialDeposit" THEN RAISE EXCEPTION 'Plan de pagos o anticipos incompleto'; END IF;
  IF (SELECT count(*) FROM "Reservation" WHERE "commercialDocumentId"=d.id)<>jsonb_array_length(d.items) OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.items) i LEFT JOIN "Reservation" r ON r."commercialDocumentId"=d.id AND r."productId"=i->>'productId' WHERE r.id IS NULL OR r.quantity<>(i->>'quantity')::integer OR r."locationId"<>d."locationId" OR r.status::text<>CASE d.status WHEN 'OPEN' THEN 'ACTIVE' WHEN 'FULFILLED' THEN 'CONSUMED' ELSE 'RELEASED' END) THEN RAISE EXCEPTION 'Reserva comercial incompleta'; END IF;
  IF EXISTS(SELECT 1 FROM "Reservation" r JOIN "StockBalance" b ON b."productId"=r."productId" AND b."locationId"=r."locationId" WHERE r."commercialDocumentId"=d.id AND b.reserved<(SELECT coalesce(sum(quantity),0) FROM "Reservation" a WHERE a."productId"=r."productId" AND a."locationId"=r."locationId" AND a."commercialDocumentId" IS NOT NULL AND a.status='ACTIVE')) THEN RAISE EXCEPTION 'Saldo reservado incompleto'; END IF;
 END IF;
 IF d.status='FULFILLED' THEN
  SELECT * INTO s FROM "PosSale" WHERE "commercialDocumentId"=d.id;
  IF s.id IS NULL OR s.total<>d.total OR (d.kind='LAYAWAY' AND paid<>d.total) OR (SELECT count(*) FROM "PosSaleItem" WHERE "saleId"=s.id)<>jsonb_array_length(d.items) OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.items) i LEFT JOIN "PosSaleItem" x ON x."saleId"=s.id AND x."productId"=i->>'productId' WHERE x.id IS NULL OR x.quantity<>(i->>'quantity')::integer OR x."lineTotal"<>(i->>'lineTotal')::numeric) THEN RAISE EXCEPTION 'La entrega requiere pago completo y factura equivalente'; END IF;
 END IF;
 IF d.status='CANCELLED' THEN
  SELECT * INTO c FROM "CommercialCancellation" WHERE "documentId"=d.id;
  IF c.id IS NULL OR (SELECT coalesce(sum(amount),0) FROM "LayawayRefund" WHERE "cancellationId"=c.id)<>paid OR (SELECT count(*) FROM "LayawayRefund" WHERE "cancellationId"=c.id)<>(SELECT count(*) FROM "LayawayPayment" WHERE "documentId"=d.id) OR EXISTS(SELECT 1 FROM "LayawayRefund" r JOIN "LayawayPayment" p ON p.id=r."paymentId" WHERE r."cancellationId"=c.id AND (p."documentId"<>d.id OR r.amount<>p.amount OR r.method<>p.method OR r."bankId" IS DISTINCT FROM p."bankId" OR r."bankName" IS DISTINCT FROM p."bankName" OR (r.method<>'CASH' AND length(btrim(r.reference))=0))) THEN RAISE EXCEPTION 'Devolución de anticipos incompleta'; END IF;
  IF c."sessionId" IS NOT NULL AND cash_session_expected(c."sessionId")<0 THEN RAISE EXCEPTION 'Efectivo insuficiente para devolver anticipos'; END IF;
 END IF;
 IF d.status='CONVERTED' AND (d.kind<>'QUOTE' OR NOT EXISTS(SELECT 1 FROM "CommercialDocument" WHERE "sourceId"=d.id AND kind='LAYAWAY')) THEN RAISE EXCEPTION 'La conversión requiere un apartado vinculado'; END IF;
 RETURN NEW;END; $$;
CREATE CONSTRAINT TRIGGER commercial_complete AFTER INSERT OR UPDATE ON "CommercialDocument" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_commercial_complete();
CREATE CONSTRAINT TRIGGER commercial_reservation_complete AFTER INSERT OR UPDATE ON "Reservation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_commercial_complete();
CREATE CONSTRAINT TRIGGER commercial_payment_complete AFTER INSERT ON "LayawayPayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_commercial_complete();
CREATE CONSTRAINT TRIGGER commercial_sale_complete AFTER INSERT ON "PosSale" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_commercial_complete();
CREATE CONSTRAINT TRIGGER commercial_cancel_complete AFTER INSERT ON "CommercialCancellation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_commercial_complete();
CREATE CONSTRAINT TRIGGER commercial_refund_complete AFTER INSERT ON "LayawayRefund" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_commercial_complete();
CREATE FUNCTION check_prepaid_sale() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE target TEXT; s "PosSale"; d "CommercialDocument"; BEGIN
 IF TG_TABLE_NAME='PosSale' THEN target:=NEW.id; ELSE target:=NEW."saleId"; END IF; SELECT * INTO s FROM "PosSale" WHERE id=target; SELECT * INTO d FROM "CommercialDocument" WHERE id=s."commercialDocumentId";
 IF EXISTS(SELECT 1 FROM "PosPayment" WHERE "saleId"=s.id AND "fromLayaway" IS DISTINCT FROM coalesce(d.kind='LAYAWAY',false)) THEN RAISE EXCEPTION 'Aplicación de anticipos inválida'; END IF;
 IF d.kind='LAYAWAY' AND EXISTS((SELECT method,"bankId",sum(amount) FROM "PosPayment" WHERE "saleId"=s.id GROUP BY method,"bankId") EXCEPT (SELECT method,"bankId",sum(amount) FROM "LayawayPayment" WHERE "documentId"=d.id GROUP BY method,"bankId")) THEN RAISE EXCEPTION 'Los anticipos no corresponden a los pagos de la venta'; END IF; RETURN NEW;END; $$;
CREATE CONSTRAINT TRIGGER prepaid_sale_valid AFTER INSERT ON "PosSale" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_prepaid_sale();
CREATE CONSTRAINT TRIGGER prepaid_payment_valid AFTER INSERT ON "PosPayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_prepaid_sale();
CREATE FUNCTION validate_commercial_cancel() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE d "CommercialDocument"; x "CashSession"; original_branch TEXT; refund_branch TEXT; BEGIN
 SELECT * INTO d FROM "CommercialDocument" WHERE id=NEW."documentId" FOR UPDATE;
 IF d.status<>'OPEN' OR NOT EXISTS(SELECT 1 FROM "UserRole" ur JOIN "Role" r ON r.id=ur."roleId" JOIN "User" u ON u.id=ur."userId" WHERE ur."userId"=NEW."createdById" AND u.active AND r.key IN ('ADMIN','SUPERADMIN','SUPERVISOR')) THEN RAISE EXCEPTION 'Solo administradores y supervisores cancelan documentos abiertos'; END IF;
 IF d.kind='LAYAWAY' THEN SELECT * INTO x FROM "CashSession" WHERE id=NEW."sessionId" FOR UPDATE;SELECT "branchId" INTO refund_branch FROM "CashRegister" WHERE id=x."registerId";SELECT "branchId" INTO original_branch FROM "Location" WHERE id=d."locationId";IF x.id IS NULL OR x."closedAt" IS NOT NULL OR x."openedById"<>NEW."createdById" OR refund_branch IS DISTINCT FROM original_branch THEN RAISE EXCEPTION 'La devolución requiere caja propia abierta de la misma sucursal'; END IF;END IF;RETURN NEW;END; $$;
CREATE TRIGGER commercial_cancel_session BEFORE INSERT ON "CommercialCancellation" FOR EACH ROW EXECUTE FUNCTION validate_commercial_cancel();
