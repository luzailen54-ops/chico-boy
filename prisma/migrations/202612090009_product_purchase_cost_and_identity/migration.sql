ALTER TABLE "Product" ADD COLUMN "purchaseCost" DECIMAL(14,4)
  CHECK ("purchaseCost" IS NULL OR "purchaseCost" >= 0);

CREATE FUNCTION catalog_product_name_key(value TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(btrim(regexp_replace(value, '[[:space:]]+', ' ', 'g')))
$$;

CREATE INDEX "Product_name_normalized_idx" ON "Product"(catalog_product_name_key(name));
CREATE INDEX "Product_sku_normalized_idx" ON "Product"(upper(btrim(sku)));

CREATE FUNCTION lock_catalog_product_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('catalog:product-identity',0));
  RETURN NULL;
END;
$$;
CREATE TRIGGER product_identity_lock BEFORE INSERT OR UPDATE OF name, sku, slug ON "Product"
  FOR EACH STATEMENT EXECUTE FUNCTION lock_catalog_product_identity();

CREATE FUNCTION validate_catalog_product_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' OR catalog_product_name_key(NEW.name) IS DISTINCT FROM catalog_product_name_key(OLD.name) THEN
    IF EXISTS (SELECT 1 FROM "Product" WHERE id<>NEW.id AND catalog_product_name_key(name)=catalog_product_name_key(NEW.name)) THEN
      RAISE unique_violation USING MESSAGE='Ya existe un producto con ese nombre', CONSTRAINT='Product_name_normalized_unique';
    END IF;
  END IF;
  IF TG_OP='INSERT' OR upper(btrim(NEW.sku)) IS DISTINCT FROM upper(btrim(OLD.sku)) THEN
    IF EXISTS (SELECT 1 FROM "Product" WHERE id<>NEW.id AND upper(btrim(sku))=upper(btrim(NEW.sku))) THEN
      RAISE unique_violation USING MESSAGE='Ya existe un producto con ese código', CONSTRAINT='Product_sku_normalized_unique';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER product_identity_valid BEFORE INSERT OR UPDATE OF name, sku, slug ON "Product"
  FOR EACH ROW EXECUTE FUNCTION validate_catalog_product_identity();
