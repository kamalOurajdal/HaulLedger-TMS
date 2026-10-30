# Resource filters

`ResourceFiltersComponent` renders the static, typed `RESOURCE_FILTERS` registry using PrimeNG controls in a responsive drawer. It owns draft edits and emits one applied value. Filtering, sorting and pagination remain server-side.

Main lists use `resourceFilterState(resource)`. It validates and restores the applied value from a resource-prefixed URL parameter, preserves unrelated query parameters, and responds to Back/Forward navigation. List request streams reset pagination when the applied query changes. Statistics streams omit sort keys and deduplicate data filters.

Defaults preserve active customers/vendors/drivers and the per-diem page's current-month preset. Reset restores defaults; Clear All removes data filters while retaining sorting. Scoped detail panels pass the same query through their existing request signals; their repositories continue to attach mandatory parent IDs. Fleet purpose controls remain outside the optional filters.

Entity autocomplete requests at most 25 matching records after the PrimeNG search delay. Names and record numbers use the existing backend comparison semantics, without per-chip label requests or loading entire reference tables. Entity choices are replaced on tenant changes.

To add a filter, first verify its key, operator and values in the resource's API read-model allowlist, then add the matching registry definition. Do not derive database paths from table columns. Date ranges serialize to inclusive calendar-day `gte`/`lte` constraints; numeric ranges use the same operators. Invalid API fields, operators and values are rejected. Filter definitions intentionally omit unsupported computed metrics.

Loads use the PostgreSQL-generated `Load.rpm` Decimal for filtering, sorting and display. Apply `api/prisma/migrations/202610300001_load_rpm/migration.sql` through the normal Prisma migration deployment before running the updated API. Zero or missing estimated miles produce null RPM. The generated column must never be included in create/update DTOs. No new index is added without query-plan evidence.

The two shared tables render plain headers. Related resource tables use the same drawer; report tables use its sorting-only mode with their existing, explicitly configured report keys.
