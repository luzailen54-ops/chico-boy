CREATE TABLE "CompanyBranding" (
 "companyId" TEXT PRIMARY KEY REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "logo" BYTEA,
 "printLogo" BYTEA,
 "logoVersion" TEXT,
 "printLogoVersion" TEXT,
 "paper" TEXT NOT NULL DEFAULT 'THERMAL80' CHECK ("paper" IN ('THERMAL80','THERMAL58','LETTER')),
 "printerProfile" TEXT NOT NULL DEFAULT 'GENERIC80' CHECK ("printerProfile" IN ('POS80_01_V7','GENERIC80','GENERIC58','LETTER')),
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "branding_logo_pair" CHECK (("logo" IS NULL) = ("logoVersion" IS NULL)),
 CONSTRAINT "branding_print_logo_pair" CHECK (("printLogo" IS NULL) = ("printLogoVersion" IS NULL)),
 CONSTRAINT "branding_logo_size" CHECK (octet_length("logo") <= 3145728 AND octet_length("printLogo") <= 3145728)
);
