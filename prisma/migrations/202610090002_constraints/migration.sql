-- Business invariants not expressible in the Prisma schema.
ALTER TABLE "Product" ADD CONSTRAINT "product_price_valid" CHECK ("price" >= 0 AND ("promotionalPrice" IS NULL OR ("promotionalPrice" >= 0 AND "promotionalPrice" <= "price")));
ALTER TABLE "Product" ADD CONSTRAINT "product_sku_normalized" CHECK ("sku" = upper(btrim("sku")) AND length("sku") > 0);
ALTER TABLE "Category" ADD CONSTRAINT "category_not_own_parent" CHECK ("parentId" IS NULL OR "parentId" <> "id");
ALTER TABLE "StockBalance" ADD CONSTRAINT "stock_balance_valid" CHECK ("onHand" >= 0 AND "reserved" >= 0 AND "reserved" <= "onHand");
ALTER TABLE "StockMovement" ADD CONSTRAINT "movement_nonzero" CHECK ("quantity" <> 0);
ALTER TABLE "Reservation" ADD CONSTRAINT "reservation_positive" CHECK ("quantity" > 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "order_item_valid" CHECK ("quantity" > 0 AND "unitPrice" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "order_subtotal_valid" CHECK ("subtotal" >= 0);
ALTER TABLE "MediaAsset" ADD CONSTRAINT "media_size_valid" CHECK ("sizeBytes" > 0);
ALTER TABLE "ProductImage" ADD CONSTRAINT "image_position_valid" CHECK ("position" >= 0);
CREATE UNIQUE INDEX "product_single_primary_image" ON "ProductImage" ("productId") WHERE "primary" = true;
