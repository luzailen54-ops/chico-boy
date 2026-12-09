ALTER TABLE "CommercialDocument" ADD COLUMN provisional BOOLEAN NOT NULL DEFAULT false,
  ADD CHECK (NOT provisional OR kind = 'QUOTE');
