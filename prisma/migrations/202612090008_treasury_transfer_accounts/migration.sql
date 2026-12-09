ALTER TABLE "PosPayment"
  ADD COLUMN "treasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  ADD CHECK ("treasuryAccountId" IS NULL OR (method='TRANSFER' AND "bankId" IS NULL));

ALTER TABLE "LayawayPayment"
  ADD COLUMN "treasuryAccountId" TEXT REFERENCES "TreasuryAccount"(id) ON DELETE RESTRICT,
  DROP CONSTRAINT "LayawayPayment_check1",
  ADD CHECK (method<>'TRANSFER' OR num_nonnulls("bankId","treasuryAccountId")=1),
  ADD CHECK ("treasuryAccountId" IS NULL OR method='TRANSFER');

CREATE OR REPLACE FUNCTION check_prepaid_sale() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target TEXT; s "PosSale"; d "CommercialDocument";
BEGIN
  IF TG_TABLE_NAME='PosSale' THEN target:=NEW.id; ELSE target:=NEW."saleId"; END IF;
  SELECT * INTO s FROM "PosSale" WHERE id=target;
  SELECT * INTO d FROM "CommercialDocument" WHERE id=s."commercialDocumentId";
  IF EXISTS(SELECT 1 FROM "PosPayment" WHERE "saleId"=s.id AND "fromLayaway" IS DISTINCT FROM coalesce(d.kind='LAYAWAY',false)) THEN
    RAISE EXCEPTION 'Aplicación de anticipos inválida';
  END IF;
  IF d.kind='LAYAWAY' AND EXISTS(
    (SELECT method,"bankId","treasuryAccountId",sum(amount)
      FROM "PosPayment" WHERE "saleId"=s.id GROUP BY method,"bankId","treasuryAccountId")
    EXCEPT
    (SELECT method,"bankId","treasuryAccountId",sum(amount)
      FROM "LayawayPayment" WHERE "documentId"=d.id GROUP BY method,"bankId","treasuryAccountId")
  ) THEN RAISE EXCEPTION 'Los anticipos no corresponden a los pagos de la venta'; END IF;
  RETURN NEW;
END;
$$;
