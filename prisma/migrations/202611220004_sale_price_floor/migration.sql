ALTER TABLE "Company" ADD COLUMN "minimumMarkupPercent" DECIMAL(6,2) NOT NULL DEFAULT 10 CHECK ("minimumMarkupPercent">=0.01 AND "minimumMarkupPercent"<=1000);
ALTER TABLE "Product" ADD COLUMN "retailPrice2" DECIMAL(14,2), ADD COLUMN "minMarkupPercent" DECIMAL(6,2);
ALTER TABLE "Product" ADD CONSTRAINT product_second_price_valid CHECK ("retailPrice2" IS NULL OR "retailPrice2">=0), ADD CONSTRAINT product_markup_valid CHECK ("minMarkupPercent" IS NULL OR ("minMarkupPercent">=0.01 AND "minMarkupPercent"<=1000));
ALTER TABLE "PosSaleItem" ADD COLUMN "minimumUnitPrice" DECIMAL(14,2), ADD COLUMN "minimumMarkupPercent" DECIMAL(6,2);
ALTER TABLE "PosSaleItem" ADD CONSTRAINT sale_line_floor_valid CHECK (("minimumUnitPrice" IS NULL AND "minimumMarkupPercent" IS NULL) OR ("minimumUnitPrice" IS NOT NULL AND "minimumMarkupPercent" IS NOT NULL AND "minimumMarkupPercent">=0.01 AND "minimumMarkupPercent"<=1000 AND "minimumUnitPrice">=ceil("unitCost"*(1+"minimumMarkupPercent"/100)*100)/100 AND "lineTotal">="minimumUnitPrice"*quantity));
CREATE FUNCTION require_sale_floor_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW."minimumUnitPrice" IS NULL OR NEW."minimumMarkupPercent" IS NULL THEN RAISE EXCEPTION 'La venta requiere validación del precio mínimo al costo'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER sale_floor_snapshot BEFORE INSERT ON "PosSaleItem" FOR EACH ROW EXECUTE FUNCTION require_sale_floor_snapshot();
ALTER TABLE "PosSaleItem" DROP CONSTRAINT "PosSaleItem_amounts";
ALTER TABLE "PosSaleItem" ADD CONSTRAINT "PosSaleItem_amounts" CHECK ("quantity">0 AND "unitPrice">=0 AND "unitCost">=0 AND "lineDiscount">=0 AND "lineDiscount"<="quantity"*"unitPrice" AND "discountPercent" BETWEEN 0 AND 100 AND "lineTotal"="quantity"*"unitPrice"-"lineDiscount" AND "priceMode" IN ('RETAIL','RETAIL2','WHOLESALE','MANUAL'));
