ALTER TABLE "PosSaleItem"
  DROP CONSTRAINT sale_line_floor_valid,
  ADD CONSTRAINT sale_line_floor_valid CHECK (
    ("minimumUnitPrice" IS NULL AND "minimumMarkupPercent" IS NULL AND "minimumExceptionApprovalId" IS NULL)
    OR (
      "minimumUnitPrice" IS NOT NULL AND "minimumMarkupPercent" BETWEEN 0.01 AND 1000
      AND "minimumMarkupPercent" IS NOT NULL
      AND "minimumUnitPrice" >= ceil("unitCost" * (1 + "minimumMarkupPercent" / 100) * 100) / 100
      AND (
        ("minimumExceptionApprovalId" IS NULL AND "lineTotal" >= "minimumUnitPrice" * quantity)
        OR ("minimumExceptionApprovalId" IS NOT NULL AND ("lineTotal" = 0 OR "lineTotal" >= ceil("unitCost" * quantity * 100) / 100))
      )
    )
  );

CREATE OR REPLACE FUNCTION check_sale_line_approved_exception() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."lineTotal" = 0 AND NEW."minimumExceptionApprovalId" IS NULL THEN
    RAISE EXCEPTION 'La bonificación requiere autorización de administración' USING ERRCODE = '23514';
  END IF;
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
      AND (NEW."lineTotal" <> 0 OR (
        entry.item->>'complimentary' = 'true'
        AND NEW."unitPrice" > 0
        AND EXISTS (
          SELECT 1 FROM "UserRole" ur JOIN "Role" r ON r.id=ur."roleId"
          WHERE ur."userId"=a."approvedById" AND r.key IN ('ADMIN','SUPERADMIN')
        )
      ))
  ) THEN
    RAISE EXCEPTION 'La línea requiere una autorización válida del mínimo' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

