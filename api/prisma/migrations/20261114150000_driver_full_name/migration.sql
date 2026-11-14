-- Stored full name so driver search can match "First Last" and "Last First".
ALTER TABLE "Driver" ADD COLUMN "name" TEXT
GENERATED ALWAYS AS (
  btrim(regexp_replace("firstName" || ' ' || "lastName", '[[:space:]]+', ' ', 'g'))
) STORED;

CREATE INDEX "Driver_companyId_name_idx" ON "Driver"("companyId", "name");
