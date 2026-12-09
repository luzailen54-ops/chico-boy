CREATE TABLE "CommercialDispatch" (
  "documentId" TEXT PRIMARY KEY REFERENCES "CommercialDocument"(id) ON DELETE RESTRICT,
  courier TEXT NOT NULL CHECK (length(btrim(courier)) > 0),
  status TEXT NOT NULL CHECK (status IN ('IN_TRANSIT','RETURNED','DELIVERED')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CHECK ((status = 'IN_TRANSIT') = ("completedAt" IS NULL))
);
