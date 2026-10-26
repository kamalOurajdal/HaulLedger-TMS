Feature code lives under `features/<name>/`:

- `<name>.models.ts` owns API record interfaces, status values, and command inputs.
- Records use backend field names, enum values, nulls, and included relationships directly.
  Decimal and date values remain JSON strings. There are no DTO or command mappers.
- `<name>.service.ts` owns list/detail signals and calls `ApiClient` through the shared HTTP base.
- The main page stays at `<name>.ts` and `<name>.html`; other components have individual folders.
- Forms inject the owning service. Shared field rendering and validation workflows stay under `shared/forms`.

Each `FeatureService` creates its own `ResourceStore`. Lists, details, selectors, filters, errors,
and related records are isolated between features. `RecordRelations` provides read-only display
projections over that feature's HTTP responses; it does not own a global cache or execute commands.

Pages and forms provide `RECORD_CONTEXT` so shared tables and selectors read the same feature
response. The route resolver selects the owning service through `feature-registry.ts`.
`ActiveResource` connects the shell pager to that store and refreshes the visible page after a
command in another feature. Cross-feature commands inject the responsible service and pass
identities explicitly; they must not assume another feature has already loaded a record.

`WorkspaceService` contains only company/user context. Model compatibility exports point to
the owning features. `record-graph.ts` indexes included records without transforming them.
Forms serialize number/date controls into API input values at submission. Display projections
(names, labels, totals, and financial summaries) stay separate from the API record interfaces.

Per diems retain their policy/review API adapter under `features/per-diems/`. Dashboard and
report services use the existing aggregate endpoints. The refactor adds no backend endpoints;
document upload remains unavailable until storage is configured.
