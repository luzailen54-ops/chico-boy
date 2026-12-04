INSERT INTO "Permission" ("key") VALUES ('inventory.writeoff') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionKey") SELECT "id",'inventory.writeoff' FROM "Role" WHERE "key" IN ('ADMIN','SUPERADMIN') ON CONFLICT DO NOTHING;
CREATE TRIGGER writeoff_document_immutable BEFORE UPDATE OR DELETE ON "InventoryDocument" FOR EACH ROW WHEN (OLD."idempotencyKey" LIKE 'writeoff:%') EXECUTE FUNCTION pos_posted_immutable();
CREATE FUNCTION protect_writeoff_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM "InventoryDocument" WHERE id=OLD."documentId" AND "idempotencyKey" LIKE 'writeoff:%') THEN RAISE EXCEPTION 'La baja registrada es inmutable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER writeoff_movement_immutable BEFORE UPDATE OR DELETE ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION protect_writeoff_movement();
CREATE FUNCTION check_writeoff_complete() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; doc_key TEXT; rows_count INTEGER; smallest INTEGER;
BEGIN
 IF TG_TABLE_NAME='InventoryDocument' THEN target:=NEW.id; ELSE target:=NEW."documentId"; END IF;
 SELECT "idempotencyKey" INTO doc_key FROM "InventoryDocument" WHERE id=target;
 IF doc_key LIKE 'writeoff:%' THEN
  SELECT COUNT(*),MIN(quantity) INTO rows_count,smallest FROM "StockMovement" WHERE "documentId"=target;
  IF rows_count<>1 OR smallest>=0 THEN RAISE EXCEPTION 'La baja requiere una única salida de mercancía'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER writeoff_complete_header AFTER INSERT ON "InventoryDocument" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_writeoff_complete();
CREATE CONSTRAINT TRIGGER writeoff_complete_movement AFTER INSERT ON "StockMovement" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_writeoff_complete();
