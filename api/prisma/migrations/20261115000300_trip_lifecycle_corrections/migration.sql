ALTER TABLE "Trip" ADD COLUMN "plannedStartDate" TIMESTAMP(3);
UPDATE "Trip" SET "plannedStartDate" = "startDate";

-- Generated unsettled earnings may be superseded only after an audit snapshot
-- has been written in this transaction. Retained settlements remain protected.
CREATE OR REPLACE FUNCTION protect_driver_earning() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM "SettlementLineItem"
      WHERE "companyId" = OLD."companyId" AND "earningId" = OLD."id"
    ) THEN
      RAISE EXCEPTION 'Correct the associated settlement before removing earned compensation';
    END IF;
    IF NOT COALESCE(OLD."sourceKey" = 'trip:' || OLD."tripId"::text
      OR OLD."sourceKey" = 'load:' || OLD."loadId"::text, false) THEN
      RAISE EXCEPTION 'Imported or manual compensation must be retained';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "AuditLog" a
      WHERE a."companyId" = OLD."companyId"
        AND a."entityType" = 'DriverEarning' AND a."entityId" = OLD."id"::text
        AND a."action" = 'EARNING_SUPERSEDED'
        AND a."createdAt" >= date_trunc('milliseconds', transaction_timestamp())
        AND a."oldValue"->>'sourceKey' = OLD."sourceKey"
        AND a."oldValue"->>'policyId' = OLD."policyId"::text
        AND a."oldValue"->>'driverId' = OLD."driverId"::text
        AND (a."oldValue"->>'amount')::numeric = OLD."amount"
        AND a."oldValue"->'inputs' = OLD."inputs"
    ) THEN
      RAISE EXCEPTION 'An earning snapshot must be audited before superseding compensation';
    END IF;
    RETURN OLD;
  END IF;
  IF (to_jsonb(NEW) - 'amount') IS DISTINCT FROM (to_jsonb(OLD) - 'amount') THEN
    RAISE EXCEPTION 'Original earning terms and inputs must be retained';
  END IF;
  IF NEW."amount" IS DISTINCT FROM OLD."amount" AND EXISTS (
    SELECT 1 FROM "SettlementLineItem" WHERE "companyId" = OLD."companyId" AND "earningId" = OLD."id"
  ) THEN
    RAISE EXCEPTION 'Reserved or finalized earnings cannot change';
  END IF;
  RETURN NEW;
END $$;
