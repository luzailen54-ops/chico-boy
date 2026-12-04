ALTER TABLE "PosSale" ADD COLUMN "correctionOfId" TEXT UNIQUE REFERENCES "PosSale"(id) ON DELETE RESTRICT;
CREATE TABLE "SaleCancellation" (id TEXT PRIMARY KEY,number SERIAL UNIQUE NOT NULL,key TEXT UNIQUE NOT NULL,"saleId" TEXT UNIQUE NOT NULL REFERENCES "PosSale"(id) ON DELETE RESTRICT,"sessionId" TEXT NOT NULL REFERENCES "CashSession"(id) ON DELETE RESTRICT,"createdById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,kind TEXT NOT NULL CHECK (kind IN ('VOID','CORRECTION')),"paymentMethod" TEXT NOT NULL CHECK("paymentMethod" IN ('CASH','CARD','TRANSFER','MIXED')),reason TEXT NOT NULL CHECK(length(btrim(reason)) BETWEEN 5 AND 300),restock BOOLEAN NOT NULL,total DECIMAL(14,2) NOT NULL CHECK(total>0),"costTotal" DECIMAL(14,2) NOT NULL CHECK("costTotal">=0),"inventoryDelta" DECIMAL(14,2) NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CHECK(kind<>'CORRECTION' OR restock));
CREATE INDEX "SaleCancellation_createdAt_idx" ON "SaleCancellation"("createdAt");
CREATE TABLE "SaleRefund" (id TEXT PRIMARY KEY,"cancellationId" TEXT NOT NULL REFERENCES "SaleCancellation"(id) ON DELETE RESTRICT,"paymentId" TEXT UNIQUE NOT NULL REFERENCES "PosPayment"(id) ON DELETE RESTRICT,method TEXT NOT NULL CHECK(method IN ('CASH','CARD','TRANSFER')),"bankId" TEXT,"bankName" TEXT,amount DECIMAL(14,2) NOT NULL CHECK(amount>0),reference TEXT NOT NULL DEFAULT '',CHECK(method='CASH' OR length(btrim(reference))>0));
CREATE INDEX "SaleRefund_cancellationId_idx" ON "SaleRefund"("cancellationId");
CREATE TABLE "SaleCancellationItem" (id TEXT PRIMARY KEY,"cancellationId" TEXT NOT NULL REFERENCES "SaleCancellation"(id) ON DELETE RESTRICT,"productId" TEXT NOT NULL,sku TEXT NOT NULL,name TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),"unitCost" DECIMAL(14,4) NOT NULL CHECK("unitCost">=0),"originalCost" DECIMAL(14,2) NOT NULL CHECK("originalCost">=0),"inventoryDelta" DECIMAL(14,2) NOT NULL,"previousQuantity" INTEGER NOT NULL,"finalQuantity" INTEGER NOT NULL,"previousCost" DECIMAL(14,4),"finalCost" DECIMAL(14,4),UNIQUE("cancellationId","productId"));
CREATE TRIGGER cancellation_immutable BEFORE UPDATE OR DELETE ON "SaleCancellation" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER refund_immutable BEFORE UPDATE OR DELETE ON "SaleRefund" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE TRIGGER cancellation_item_immutable BEFORE UPDATE OR DELETE ON "SaleCancellationItem" FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
CREATE FUNCTION check_sale_cancellation() RETURNS trigger LANGUAGE plpgsql AS $$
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
 SELECT x."openingAmount"+COALESCE((SELECT SUM(p.amount) FROM "PosPayment" p JOIN "PosSale" invoice ON invoice.id=p."saleId" WHERE invoice."sessionId"=x.id AND p.method='CASH'),0)-COALESCE((SELECT SUM(r.amount) FROM "SaleRefund" r JOIN "SaleCancellation" z ON z.id=r."cancellationId" WHERE z."sessionId"=x.id AND r.method='CASH'),0) INTO v FROM "CashSession" x WHERE x.id=c."sessionId";
 IF v<0 THEN RAISE EXCEPTION 'Efectivo insuficiente para la devolución'; END IF;
 RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER cancellation_complete AFTER INSERT ON "SaleCancellation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sale_cancellation();
CREATE CONSTRAINT TRIGGER refund_complete AFTER INSERT ON "SaleRefund" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sale_cancellation();
CREATE CONSTRAINT TRIGGER cancellation_items_complete AFTER INSERT ON "SaleCancellationItem" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sale_cancellation();
CREATE CONSTRAINT TRIGGER correction_link_complete AFTER INSERT ON "PosSale" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sale_cancellation();
CREATE FUNCTION validate_correction_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW."correctionOfId" IS NOT NULL AND NOT EXISTS(SELECT 1 FROM "SaleCancellation" WHERE "saleId"=NEW."correctionOfId" AND kind='CORRECTION') THEN RAISE EXCEPTION 'Referencia de corrección no válida'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER correction_link_valid BEFORE INSERT ON "PosSale" FOR EACH ROW EXECUTE FUNCTION validate_correction_link();
INSERT INTO "Permission" (key) VALUES ('sales.cancel') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT id,'sales.cancel' FROM "Role" WHERE key IN ('ADMIN','SUPERADMIN') ON CONFLICT DO NOTHING;
CREATE FUNCTION validate_cancellation_session() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE x "CashSession"; original_branch TEXT; refund_branch TEXT;
BEGIN
 SELECT * INTO x FROM "CashSession" WHERE id=NEW."sessionId" FOR UPDATE;
 IF x.id IS NULL OR x."closedAt" IS NOT NULL OR x."openedById"<>NEW."createdById" THEN RAISE EXCEPTION 'La devolución requiere una caja propia abierta'; END IF;
 SELECT r."branchId" INTO original_branch FROM "PosSale" s JOIN "CashSession" c ON c.id=s."sessionId" JOIN "CashRegister" r ON r.id=c."registerId" WHERE s.id=NEW."saleId";
 SELECT "branchId" INTO refund_branch FROM "CashRegister" WHERE id=x."registerId";
 IF original_branch IS DISTINCT FROM refund_branch THEN RAISE EXCEPTION 'Sucursal de devolución no válida'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER cancellation_session_valid BEFORE INSERT ON "SaleCancellation" FOR EACH ROW EXECUTE FUNCTION validate_cancellation_session();
