-- User requested a visible catalog by default; applied once, later explicit hides are preserved.
ALTER TABLE "Product" ALTER COLUMN "visible" SET DEFAULT true;
INSERT INTO "AuditEvent" ("id","action","entity","entityId","metadata","createdAt")
SELECT 'catalog-visible-' || "id", 'catalog.visibility.default', 'Product', "id", '{"previousVisible":false,"visible":true,"reason":"Catálogo visible por defecto solicitado por el administrador"}'::jsonb, now()
FROM "Product" WHERE "visible"=false;
UPDATE "Product" SET "visible"=true,"updatedAt"=now() WHERE "visible"=false;
