CREATE OR REPLACE FUNCTION validate_cancellation_session() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  session "CashSession";
  original_register "CashRegister";
  refund_register "CashRegister";
BEGIN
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
