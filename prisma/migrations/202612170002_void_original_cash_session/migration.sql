CREATE OR REPLACE FUNCTION validate_cancellation_session() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target "CashSession";
  original_session_id TEXT;
  original_register "CashRegister";
  refund_register "CashRegister";
BEGIN
  SELECT * INTO target FROM "CashSession" WHERE id = NEW."sessionId" FOR UPDATE;
  IF target.id IS NULL THEN
    RAISE EXCEPTION 'Sesión de caja no válida';
  END IF;

  SELECT "sessionId" INTO original_session_id FROM "PosSale" WHERE id = NEW."saleId";
  IF NEW.kind = 'VOID' THEN
    IF original_session_id IS DISTINCT FROM target.id THEN
      RAISE EXCEPTION 'La anulación debe vincularse a la sesión original';
    END IF;
    RETURN NEW;
  END IF;

  IF target."closedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'La corrección requiere una caja abierta';
  END IF;
  SELECT r.* INTO original_register FROM "CashSession" c
    JOIN "CashRegister" r ON r.id = c."registerId" WHERE c.id = original_session_id;
  SELECT * INTO refund_register FROM "CashRegister" WHERE id = target."registerId";
  IF original_register."branchId" IS DISTINCT FROM refund_register."branchId" THEN
    RAISE EXCEPTION 'Sucursal de devolución no válida';
  END IF;
  IF target."openedById" <> NEW."createdById"
     AND original_register."locationId" IS DISTINCT FROM refund_register."locationId" THEN
    RAISE EXCEPTION 'Para corregir en la caja de otro usuario, elige una del mismo almacén de la factura';
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION cash_session_expected(TEXT) RENAME TO cash_session_expected_before_closed_void;

-- Later voids are linked to the drawer for traceability. Their cash comes from
-- treasury, so the completed cash count retains its recorded expected amount.
CREATE FUNCTION cash_session_expected(target TEXT) RETURNS NUMERIC LANGUAGE sql AS $$
  SELECT CASE WHEN x."closedAt" IS NOT NULL AND x."expectedAmount" IS NOT NULL
    THEN x."expectedAmount"
    ELSE cash_session_expected_before_closed_void(x.id)
      + COALESCE((
        SELECT SUM(r.amount) FROM "SaleRefund" r
        JOIN "SaleCancellation" c ON c.id = r."cancellationId"
        WHERE c."sessionId" = x.id AND c.kind = 'VOID' AND r.method = 'CASH'
          AND c."createdAt" >= x."closedAt"
      ), 0)
    END
  FROM "CashSession" x WHERE x.id = target
$$;
