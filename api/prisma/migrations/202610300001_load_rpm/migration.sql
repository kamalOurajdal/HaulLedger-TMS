-- Keep commercial RPM numeric and consistent across all writers.
-- Missing or zero route miles have no meaningful RPM.
ALTER TABLE "Load" ADD COLUMN "rpm" DECIMAL(20,6)
GENERATED ALWAYS AS ("rate" / NULLIF("estimatedRouteMiles", 0)) STORED;
