CREATE TABLE "InvoiceCorrectionRoot" (
  "saleId" TEXT PRIMARY KEY REFERENCES "PosSale"(id) ON DELETE RESTRICT,
  "originalId" TEXT NOT NULL REFERENCES "PosSale"(id) ON DELETE RESTRICT,
  CHECK ("saleId" <> "originalId")
);
CREATE INDEX "InvoiceCorrectionRoot_originalId_idx" ON "InvoiceCorrectionRoot"("originalId");

WITH RECURSIVE chain("saleId","originalId") AS (
  SELECT id,id FROM "PosSale" WHERE "correctionOfId" IS NULL
  UNION ALL
  SELECT replacement.id,chain."originalId"
  FROM chain JOIN "PosSale" replacement ON replacement."correctionOfId"=chain."saleId"
)
INSERT INTO "InvoiceCorrectionRoot"("saleId","originalId")
SELECT "saleId","originalId" FROM chain WHERE "saleId"<>"originalId";

CREATE FUNCTION set_invoice_correction_root() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "InvoiceCorrectionRoot"("saleId","originalId")
    VALUES (NEW.id,COALESCE((SELECT "originalId" FROM "InvoiceCorrectionRoot" WHERE "saleId"=NEW."correctionOfId"),NEW."correctionOfId"));
  RETURN NEW;
END;
$$;
CREATE TRIGGER invoice_correction_root_insert AFTER INSERT ON "PosSale"
  FOR EACH ROW WHEN (NEW."correctionOfId" IS NOT NULL) EXECUTE FUNCTION set_invoice_correction_root();
CREATE TRIGGER invoice_correction_root_immutable BEFORE UPDATE OR DELETE ON "InvoiceCorrectionRoot"
  FOR EACH ROW EXECUTE FUNCTION pos_posted_immutable();
