CREATE TABLE "DrawerOpeningRequest" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "assignedToId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "tokenHash" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DrawerOpeningRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DrawerOpeningRequest_tokenHash_key" ON "DrawerOpeningRequest"("tokenHash");
CREATE INDEX "DrawerOpeningRequest_assignedToId_status_expiresAt_idx" ON "DrawerOpeningRequest"("assignedToId","status","expiresAt");
CREATE INDEX "DrawerOpeningRequest_sessionId_requestedById_createdAt_idx" ON "DrawerOpeningRequest"("sessionId","requestedById","createdAt");
