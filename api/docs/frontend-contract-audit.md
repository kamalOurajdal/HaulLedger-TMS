# Frontend integration contract audit

Audit performed against the existing Angular 22/PrimeNG 22 UI and NestJS 12/Prisma 7 API before integration changes. This is an implementation checklist; unchecked items remain work in progress.

| Feature              | Initial classification | Required integration work                                                                                                                             |
| -------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication       | BACKEND MISSING        | Add native email/password signup, cookie sessions, rotation, CSRF protection, logout, safe `/auth/me`; retain the existing identity-provider boundary |
| Company/users        | MINOR MISMATCH         | Authenticated company/user context; persistent onboarding and company/default settings; keep tenant context server-derived                            |
| Repository lifecycle | FRONTEND OUTDATED      | Remove runtime mock factories, introduce HTTP repository providers and cancellable paged queries; keep mocks explicit in tests                        |
| Customer/vendor      | MINOR MISMATCH         | Map enum labels, expose efficient relationship/summary reads, use remote pagination and search                                                        |
| Truck/trailer        | MINOR MISMATCH         | Map unit/plate/location fields; preserve compliance fields; derive assignment from trips; availability selectors                                      |
| Driver               | MINOR MISMATCH         | Map nested UI pay/license fields to backend DTOs; preserve additional profile fields and summaries                                                    |
| Load/stops           | MINOR MISMATCH         | Server numbers and UUIDs; ISO dates and Decimal strings; projection for party/route/assignment; async final-submit mutation                           |
| Trip/dispatch        | MATCH                  | Use transactional dispatch/reassign/remove/stop-order/mileage/delivery endpoints; hydrate detail relationships on reload                              |
| Expense/category     | MINOR MISMATCH         | Map paid-by and adjustment fields; use actual adjustment IDs; preserve backend allocation and archive semantics                                       |
| Fuel/maintenance     | MATCH                  | One atomic backend workflow, never two independent frontend financial writes                                                                          |
| Invoice/payment      | MINOR MISMATCH         | Map invoice lines/payment allocations; use authoritative balances and generated numbers; eligible load selector                                       |
| Settlement/per diem  | MINOR MISMATCH         | Backend preview/eligibility and source IDs; authoritative totals and lifecycle transitions                                                            |
| Profitability        | FRONTEND OUTDATED      | Replace local business calculations with backend read results; distinguish unavailable/loading from zero                                              |
| IFTA                 | FRONTEND OUTDATED      | Fetch quarter preparation, jurisdiction/source selection and exceptions; remove fixed demo quarter assumptions                                        |
| Dashboard            | BACKEND MISSING        | Focused backend projection with totals, counts, recent trips and attention items                                                                      |
| Documents/inbox      | MINOR MISMATCH         | Real metadata and extraction review; upload must clearly require configured storage rather than claim a file was uploaded                             |
| Settings/onboarding  | BACKEND MISSING        | Persist company profile, driver/profitability defaults, onboarding progress; no fake Telegram connection                                              |
| Table/query UX       | FRONTEND OUTDATED      | Server pagination, debounced search, stale-request cancellation, loading/error/empty states                                                           |
| Forms/actions        | FRONTEND OUTDATED      | Await backend confirmation before success/close; field errors and duplicate-submit guards                                                             |

Implementation decisions:

- Keep the established UI, domain models, stepped forms and service/repository boundary. Isolate DTO adapters and map only intentional field differences.
- Backend services own all lifecycle and financial rules. Retain legacy local workflows only in explicit test mocks.
- HTTP-only short-lived access and rotating refresh credentials; store hashes in PostgreSQL. No authentication credential in localStorage. Email is a globally unique normalized identity for the current one-company-per-user model.
- Cookie-authenticated mutations require trusted Origin and a custom request header in addition to SameSite cookies. Default deployment uses the Angular development proxy / a production same-origin reverse proxy.
- Use paged lists, bounded searchable selectors, and focused detail/dashboard projections. Do not load all tenant records into the browser or issue one relationship request per row.
- Preserve the existing development data with additive migrations. Native signup creates defaults only, without seed business records.

Verification baseline before integration: backend build, typecheck, lint, 20 unit tests, 17 database workflow tests, 13 HTTP tests and compiled-server smoke all passed. Frontend build and 56 tests passed. Browser visual testing was unavailable in the earlier environment and has not been claimed.
