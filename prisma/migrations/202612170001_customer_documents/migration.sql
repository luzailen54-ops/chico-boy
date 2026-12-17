ALTER TABLE "Customer"
ADD COLUMN "documentType" TEXT,
ADD COLUMN "documentNumber" TEXT,
ADD COLUMN "rnc" TEXT;

CREATE UNIQUE INDEX "Customer_documentNumber_key" ON "Customer"("documentNumber");
