ALTER TABLE "PosSale"
  ADD CONSTRAINT "PosSale_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "PriceApproval"("id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

ALTER TABLE "PosSaleItem"
  ADD COLUMN "minimumExceptionApprovalId" TEXT,
  ADD CONSTRAINT "PosSaleItem_minimumExceptionApprovalId_fkey"
    FOREIGN KEY ("minimumExceptionApprovalId") REFERENCES "PriceApproval"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  DROP CONSTRAINT sale_line_floor_valid,
  ADD CONSTRAINT sale_line_floor_valid CHECK (
    ("minimumUnitPrice" IS NULL AND "minimumMarkupPercent" IS NULL AND "minimumExceptionApprovalId" IS NULL)
    OR (
      "minimumUnitPrice" IS NOT NULL AND "minimumMarkupPercent" BETWEEN 0.01 AND 1000
      AND "minimumMarkupPercent" IS NOT NULL
      AND "minimumUnitPrice" >= ceil("unitCost" * (1 + "minimumMarkupPercent" / 100) * 100) / 100
      AND (
        ("minimumExceptionApprovalId" IS NULL AND "lineTotal" >= "minimumUnitPrice" * quantity)
        OR ("minimumExceptionApprovalId" IS NOT NULL AND "lineTotal" >= ceil("unitCost" * quantity * 100) / 100)
      )
    )
  );

CREATE FUNCTION check_sale_line_approved_exception() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."minimumExceptionApprovalId" IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM "PosSale" s
    JOIN "PriceApproval" a ON a.id = s."approvalId"
    CROSS JOIN LATERAL jsonb_array_elements(a.payload->'items') AS entry(item)
    WHERE s.id = NEW."saleId"
      AND a.id = NEW."minimumExceptionApprovalId"
      AND a.status IN ('APPROVED','ADJUSTED')
      AND a."approvedById" IS NOT NULL
      AND a."requestedById" = s."createdById"
      AND a."saleKey" = s.key
      AND entry.item->>'productId' = NEW."productId"
      AND (entry.item->>'quantity')::numeric = NEW.quantity
      AND (entry.item->>'lineTotal')::numeric = NEW."lineTotal"
      AND (entry.item->>'approvedCost')::numeric = NEW."unitCost"
  ) THEN
    RAISE EXCEPTION 'La línea requiere una autorización válida del mínimo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER verify_sale_line_approved_exception
BEFORE INSERT OR UPDATE ON "PosSaleItem"
FOR EACH ROW EXECUTE FUNCTION check_sale_line_approved_exception();
