# Resource detail UI audit

Implemented on 2026-11-14. All 12 routed resource detail pages were reviewed, along with their tabs, embedded tables, loading views, document review drawer, route timeline, and per diem sections.

## Reviewed pages

| Resource    | Reviewed sections and tabs                                                            | Main changes                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drivers     | Overview, Trips, Loads, Pay & Settlements, Expenses, Per Diems, Documents, Compliance | Styled previously unstyled facts; grouped dispatch and contact information opposite pay/policy; themed pay information; displayed existing request errors with retry. |
| Trips       | Overview, Loads, Expenses, Fuel, Documents; per diem disclosure and dialogs           | Grouped operational fields separately from financial costs/margin; added disclosure state for assistive technology.                                                   |
| Loads       | Overview, Invoices, Documents; route stops                                            | Removed absolute positioning and forced column stretching; stops size naturally; standardized commercial and dispatch fields.                                         |
| Trucks      | Overview, Trips, Loads, Expenses, Fuel, Maintenance, Documents                        | Natural card heights, compact two-column equipment fields, consistent context and missing-value labels.                                                               |
| Trailers    | Overview, Trips, Loads, Expenses, Maintenance, Documents                              | Balanced maintenance/activity and equipment information; themed inspection callout; readable missing-date fallbacks.                                                  |
| Customers   | Overview, Loads, Invoices, Payments, Documents, Notes                                 | Compact account fields, secondary edit action, notes fallback, responsive notes editor.                                                                               |
| Vendors     | Overview, Expenses, Fuel Transactions, Maintenance, Documents                         | Consistent account information and explanatory panel; secondary edit action.                                                                                          |
| Expenses    | Transaction details, related operational records                                      | Added back navigation; responsive field grid; compact linked-record actions.                                                                                          |
| Fuel        | Purchase details, linked expense                                                      | Added back navigation; readable header date; responsive purchase fields.                                                                                              |
| Invoices    | Metadata, line items, totals, Payments and Documents disclosures, Notes               | Three-column metadata, compact aligned totals, consistent disclosure surfaces, labeled PrimeNG load selector, empty document state.                                   |
| Settlements | Summary and source line items                                                         | Formatted period dates; aligned monetary values; wrapping source items; empty source state.                                                                           |
| Maintenance | Service details, Expenses, existing edit/delete dialogs                               | Consistent back navigation, section title, responsive service fields, empty and missing-record states.                                                                |

The routed-page inventory was checked against `app.routes.ts`. No resource detail route was omitted.

## Shared patterns and UI changes

- Added four small attribute directives in `detail-layout.ts`: page containment/tab presentation, natural-height sections, descriptive fields, and financial rows. They retain native semantic markup and allow each resource to choose its own columns.
- Extended the existing `PageHeader` with an optional status projection beside the title. Actions wrap independently and use consistent gaps. Existing list-page callers continue using the default content slot.
- Reused `StatCard`, `StatusBadge`, `EmptyState`, `ErrorState`, `LoadingContent`, `RelationshipStrip`, record actions, and existing resource tables. No new dependencies or theme system.
- Kept PrimeNG tabs and their existing selection/mounting logic, enabling scroll controls for narrow screens. Invoice disclosures remain disclosures with their existing mounting behavior.
- Removed repeated table wrapper borders. Scoped numeric table alignment to detail pages. Embedded fuel/load search labels and the maintenance table header were corrected.
- Reused semantic surface, heading, muted, accent, and border variables from the existing `.app-dark` system. Removed light-only surface utilities from driver pay and policy details and hardcoded callout border colors from the modified detail templates.
- Applied `items-start`, `min-w-0`, wrapping text, responsive field columns, and flexible action groups. No fixed heights, spacers, masonry, or minimum heights were added to balance cards.
- Retained definition-list semantics and accessible labels; decorative back icons are hidden from assistive technology. The per diem disclosure reports its expanded state, policy loading is announced, and its existing error text now renders correctly.
- Updated shared skeleton spacing and fields; removed skeleton-only Activity labels that did not correspond to real tabs.

## Functionality preservation

No services, API contracts, routes, permissions, calculations, validators, submissions, or fetching logic were changed. All 12 pages retain their action handlers, tab panels, and related-record filters; these were compared against the starting index. Existing staged backend edits and `settlements-table.html` were left untouched.

## Validation

- `npm run build`: **passed**, including browser and server bundles. The final run required local loopback access for Angular’s server-rendering build step after a sandboxed retry hit `listen EPERM ::1`.
- Full test suite: **282 passed, 61 failed across 49 test files**. An isolated copy of the starting code, including the user's staged changes, produced the same counts and the exact same 61 failing test names. There are no newly failing tests. Existing failures include missing `DialogService`/`FormWorkflow` providers and outdated action/form expectations.
- `npm run check:styles`: reports the same two baseline errors in untouched `core/layout/workspace-search.html`: `group-hover:bg-primary-50` and `dark:group-hover:bg-primary-900/40`. No modified file is reported by the checker.
- Prettier check: **passed** for every modified source file and the new layout directives.
- `git diff --check`: passed.
- Browser runtime setup and discovery completed, but no browser connections were available. Desktop, tablet, mobile, and light/dark screenshot inspection remains outstanding. Responsive behavior and theme compatibility were reviewed in templates and generated styles; visual verification is not claimed.

## Modified files

- [ui/src/app/features/customers/customer-detail/customer-detail.html](../ui/src/app/features/customers/customer-detail/customer-detail.html)
- [ui/src/app/features/detail-loading.ts](../ui/src/app/features/detail-loading.ts)
- [ui/src/app/features/documents/documents-table.html](../ui/src/app/features/documents/documents-table.html)
- [ui/src/app/features/drivers/driver-detail/driver-detail.html](../ui/src/app/features/drivers/driver-detail/driver-detail.html)
- [ui/src/app/features/drivers/driver-detail/driver-detail.ts](../ui/src/app/features/drivers/driver-detail/driver-detail.ts)
- [ui/src/app/features/expenses/expense-detail/expense-detail.html](../ui/src/app/features/expenses/expense-detail/expense-detail.html)
- [ui/src/app/features/fuel/fuel-detail/fuel-detail.html](../ui/src/app/features/fuel/fuel-detail/fuel-detail.html)
- [ui/src/app/features/fuel/fuel-table.html](../ui/src/app/features/fuel/fuel-table.html)
- [ui/src/app/features/invoices/invoice-detail/invoice-detail.html](../ui/src/app/features/invoices/invoice-detail/invoice-detail.html)
- [ui/src/app/features/invoices/invoice-detail/invoice-detail.ts](../ui/src/app/features/invoices/invoice-detail/invoice-detail.ts)
- [ui/src/app/features/loads/load-details/load-detail.html](../ui/src/app/features/loads/load-details/load-detail.html)
- [ui/src/app/features/loads/load-details/route/route.html](../ui/src/app/features/loads/load-details/route/route.html)
- [ui/src/app/features/loads/load-details/route/route.ts](../ui/src/app/features/loads/load-details/route/route.ts)
- [ui/src/app/features/loads/loads-table.html](../ui/src/app/features/loads/loads-table.html)
- [ui/src/app/features/maintenance/maintenance-detail/maintenance-detail.ts](../ui/src/app/features/maintenance/maintenance-detail/maintenance-detail.ts)
- [ui/src/app/features/maintenance/maintenance-table.html](../ui/src/app/features/maintenance/maintenance-table.html)
- [ui/src/app/features/per-diems/policy-summary/policy-summary.ts](../ui/src/app/features/per-diems/policy-summary/policy-summary.ts)
- [ui/src/app/features/settlements/settlement-detail/settlement-detail.html](../ui/src/app/features/settlements/settlement-detail/settlement-detail.html)
- [ui/src/app/features/trailers/trailer-detail/trailer-detail.html](../ui/src/app/features/trailers/trailer-detail/trailer-detail.html)
- [ui/src/app/features/trips/trip-detail/trip-detail.html](../ui/src/app/features/trips/trip-detail/trip-detail.html)
- [ui/src/app/features/trucks/truck-detail/truck-detail.html](../ui/src/app/features/trucks/truck-detail/truck-detail.html)
- [ui/src/app/features/vendors/vendor-detail/vendor-detail.html](../ui/src/app/features/vendors/vendor-detail/vendor-detail.html)
- [ui/src/app/shared/components/detail-layout.ts](../ui/src/app/shared/components/detail-layout.ts)
- [ui/src/app/shared/components/relationship-strip.ts](../ui/src/app/shared/components/relationship-strip.ts)
- [ui/src/app/shared/components/ui.ts](../ui/src/app/shared/components/ui.ts)

This report is the only additional documentation file.
