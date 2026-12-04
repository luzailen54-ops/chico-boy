CREATE OR REPLACE FUNCTION protect_writeoff_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM "InventoryDocument" WHERE id=OLD."documentId" AND "idempotencyKey" LIKE 'writeoff:%') THEN RAISE EXCEPTION 'La baja registrada es inmutable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF EXISTS (SELECT 1 FROM "InventoryDocument" WHERE id=NEW."documentId" AND "idempotencyKey" LIKE 'writeoff:%') THEN RAISE EXCEPTION 'No se pueden agregar movimientos a una baja registrada'; END IF;
 RETURN NEW;
END; $$;
