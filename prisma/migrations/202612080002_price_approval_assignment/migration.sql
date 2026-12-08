ALTER TABLE "PriceApproval" ADD COLUMN "assignedToId" TEXT;
CREATE INDEX "PriceApproval_assignedToId_status_expiresAt_idx"
    ON "PriceApproval"("assignedToId", "status", "expiresAt");
