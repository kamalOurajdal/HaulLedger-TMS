# HaulLedger API

NestJS 12 modular monolith for commercial loads, trip execution, operating expenses, customer billing, driver settlements, and profitability reporting. It preserves the starter's TypeScript 6 and Vitest stack. PostgreSQL 17 and Prisma 7 provide persistence; money is stored as `NUMERIC` and calculated with `Prisma.Decimal`.

## Local setup

Requires Node 24.11+ and Docker Compose, or an existing PostgreSQL database.

```bash
npm ci
cp .env.example .env
docker compose up -d postgres
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
npm run dev
```

The example database listens on `localhost:55432`. Its credentials are for local development only. `prisma:seed` refuses production, creates a dedicated development tenant, and prints its company and owner UUIDs. Repeating it leaves existing tenant records unchanged.

- API: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/api/docs`
- OpenAPI JSON: `http://localhost:3000/api/docs-json`
- Public health: `GET /api/v1/health`

Authentication is **disabled and denies access by default**. To use the seeded owner locally, set these values in your ignored `.env` and restart:

```dotenv
AUTH_MODE=development
DEV_USER_ID=<ownerId printed by seed>
DEV_AUTH_TOKEN=<random local token of at least 32 characters>
```

Send `Authorization: Bearer <your local token>`, including through Swagger's **Authorize** button. Generate a local token with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Development credentials are rejected in production. The Angular UI currently remains mock-backed; replacing its repository implementations with HTTP adapters is a separate integration step.

## Architecture and invariants

`src/modules/` owns business capabilities. Controllers only handle HTTP input and delegate to application services. `common/domain/` contains pure Decimal calculations, odometer mileage, and commercial stop validation. `database/` owns Prisma lifecycle, serializable transactions with bounded retries, business-number sequences, audit writes, and reference validation. Schemas are split across files in `prisma/schema/` by domain.

| Module                    | Responsibility                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Auth, companies, users    | Verified identity, tenant context, roles and tenant administration                                            |
| Customers, vendors, fleet | Commercial parties and independently managed trucks, trailers, drivers                                        |
| Loads                     | Customer revenue and ordered commercial stop requirements                                                     |
| Trips and dispatch        | Asset assignments, retained load assignment history, dates and odometers                                      |
| Expenses                  | Operating-cost ledger, categories, trip/asset associations, driver adjustments                                |
| Fuel, maintenance         | Operational detail with exactly one linked ledger expense                                                     |
| Invoices, payments        | Multiple-load invoices, partial payments, one invoice per payment, and permanent payment deletion                                    |
| Settlements, per diems    | Source-linked earnings, reimbursement, recovery, allowances and payment                                       |
| Documents, inbox          | Metadata, extraction review, and confirmed fields; no binary database storage                                 |
| Profitability, reports    | Trip/truck margins, customer revenue, and company operating results                                           |
| Integrations              | Typed boundaries for routing, telematics, fuel cards, object storage, extraction, notification and accounting |

Feature controllers own their read and write endpoints. Use `/loads`, and `/loads/stats` (and the equivalent routes for other features); dashboard and global search are `/dashboard` and `/search`. The former `/workspace/*` routes have been removed. Lists include `data` and `meta`; feature details include `data`. For trips, trucks, trailers, drivers, customers, and vendors, each resource in `data` includes its own `financials` object. Driver, truck, and trailer list and detail reads expose `currentTrip` (the single active trip, or `null`) instead of the internal `trip_driver`, `trip_truck`, and `trip_trailer` arrays; trip history is queried separately. Driver financials also include `stats` (monthly activity/pay) and `period` (current settlement estimates). No response-level financial map is returned. Load reads expose `assignment` (active assignment, otherwise the latest completed assignment, or `null`) with its nested `trip`; `tripLoad_load` stays internal to persistence and is omitted from these responses. Per-diem endpoints retain their review summaries and direct detail response.

Each feature keeps its filters, sort columns, relation selections, and enum exports in its folder. Database enum values come from Prisma through `*.enums.ts`; feature-only choices use TypeScript enums there. Shared query helpers in `common/query` handle pagination and filter/sort mechanics without choosing a model or exposing generic resource endpoints.

Use feature status enums in DTOs, queries, transitions, and lifecycle policies instead of string literals. Application errors and lifecycle blockers use the shared `ErrorCode` enum in `common/domain/error-code.ts`; `DomainError`, `invariant`, and dependency helpers enforce it. Prisma error identifiers are kept separately in `database/prisma-error-code.ts`. These enums preserve the existing API string values.

A **Load** owns customer freight, rate, and commercial `LoadStop` pickup/delivery requirements. A **Trip** owns truck, driver, optional trailer, dates, odometers, expenses, and its financial result. `TripLoad` retains assignment history and permits zero or more assigned loads. Partial unique indexes prevent conflicting active assignments.

Create/dispatch leaves the start odometer unset. `POST /trips/:id/start` confirms a start date (default now) and start odometer (default `Truck.currentOdometer`). `POST /trips/:id/complete` requires end date and end odometer. Both workflows update the truck transactionally without lowering its odometer. Completed-trip `actualMiles` (also exposed as derived `totalMiles` in financial summaries) is end minus start; unfinished or unmeasured trips return null. Per-mile metrics return null for unknown/zero mileage. Fuel contributes through its linked Expense once. Truck mileage totals union measured odometer intervals to prevent historical overlap from inflating miles.

`Truck.currentOdometer` maps to the existing database `odometer` column. The truck form retains Current Odometer; MPG is derived from completed-trip miles and linked diesel gallons. Settlements keep load-linked pay: percentage pay remains automatic, single-load mileage pay uses trip odometers, and multi-load mileage/flat pay requires confirmed amounts without route allocations.

**Expense is the cost ledger.** Fuel and maintenance costs are included once through their linked expense. Trip Margin subtracts direct trip expenses and driver costs from assigned load revenue. Company Operating Result includes all ledger expenses and driver costs. Customer reporting covers revenue and billing. See [financial reporting and migration notes](docs/financial-simplification.md).

Driver reimbursements repay an expense already counted in the ledger. Deductions remain settlement adjustments. Settlement totals come from line items; expense adjustment and per-diem amounts come from the source record, not a submitted replacement amount. Drafts reserve sources, payment settles them, and voiding releases reservations while retaining history. Hourly, salary, and custom pay require confirmed input. Approved/paid load-pay lines replace estimates in profitability; approved unassigned bonuses and allowances remain visible in overview costs.

## Security and tenancy

Every business row carries `companyId`, including child records. Composite foreign keys require parent and child to share that tenant. Services scope reads and writes with the authenticated actor's company; request bodies cannot choose a tenant. `AuthGuard` resolves the verified identity to an active database user before `RoleGuard` runs.

- Owners/admins administer their tenant; only owners can grant or modify owner access. The last active owner cannot be removed.
- Dispatchers write loads, trips, fleet, and documents.
- Accountants write expenses, billing, settlements, preparation reports, and documents.
- Viewers can read business resources and cannot mutate them.
- Driver self-service is reserved for a future own-record policy and currently denied.

Production requires `AUTH_MODE=jwks`, HTTPS issuer/JWKS URLs, and an audience. JWT signature, issuer, audience, subject, issue time and expiration are verified; the token subject maps to `User.authSubject`. No password storage or sign-in endpoint is implemented. Connect an identity provider and provision its verified subjects.

Tenant provisioning is an operator command, outside the tenant-scoped HTTP API. Company HTTP administration is `GET/PATCH /companies/current`; there is no cross-tenant listing or tenant-deletion endpoint.

```bash
npm run company:provision -- \
  --name "Carrier LLC" \
  --owner-email owner@example.com \
  --owner-subject "verified-provider-subject" \
  --first-name First --last-name Last
```

The command atomically creates the tenant, its owner, and system expense categories. Additional users can be provisioned by an authorized tenant administrator through `/users`.

Helmet, explicit CORS origins, strict DTO whitelisting, pagination limits, and 120 requests/minute per client are enabled. Rate-limit storage is process-local; use a shared adapter before running multiple API replicas. Forwarded client addresses are not trusted by default. Invoice and payment deletion permanently removes the selected records while retaining audit entries and recalculating affected balances. Error responses contain safe codes and request IDs. Structured logs contain route, duration, tenant and user IDs, with no bearer tokens or request bodies.

## Configuration

| Variable                                        | Purpose                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| `DATABASE_URL`                                  | PostgreSQL connection URL; required                                  |
| `NODE_ENV`                                      | `development`, `test`, or `production`                               |
| `PORT`                                          | HTTP port; default `3000`                                            |
| `CORS_ORIGINS`                                  | Comma-separated exact origins; required in production                |
| `SWAGGER_ENABLED`                               | Enabled by default outside production; explicit opt-in in production |
| `AUTH_MODE`                                     | `disabled`, local-only `development`, or `jwks`                      |
| `DEV_USER_ID`, `DEV_AUTH_TOKEN`                 | Explicit local credentials, never production                         |
| `AUTH_ISSUER`, `AUTH_AUDIENCE`, `AUTH_JWKS_URL` | Identity-provider verification                                       |
| `TEST_DATABASE_URL`                             | Dedicated migrated database ending in `_test`                        |

Future provider credentials belong in validated configuration when a provider is installed. S3, ELD/GPS, fuel-card, QuickBooks, Telegram/email, notification, OCR and queue providers are not installed. `DocumentProcessingService` is ready for a queue consumer and writes review suggestions without creating expenses, invoices, or loads.

## API contracts

All paths below are relative to `/api/v1`. See Swagger for DTO fields and enums.

- Decimal money, quantities and rates are JSON **strings**, for example `"2500.00"`. Responses may omit trailing zeros (`"2500"`); HTTP adapters should parse intentionally.
- Dates use ISO strings; financial day fields are stored as PostgreSQL dates. Invoice aging uses UTC days. Jurisdiction mileage records include an explicit reporting date.
- UUIDs identify records. The server assigns `HL-1001`, `T-1001`, `INV-1001`, and `SET-1001` using atomic per-company counters.
- Lists accept `page`, `pageSize` (max 100), `sortBy` (`createdAt`/`updatedAt`) and `sortOrder`. Domain query DTOs add relevant status, party, asset, trip, date and search filters.
- A list returns `{ data: [...], meta: { page, pageSize, total, totalPages } }`.
- PATCH preserves omitted fields and rejects explicit nulls. Use workflow endpoints for lifecycle transitions.
- Errors return `{ statusCode, code, message, requestId, reasons? }`. Lifecycle dependency reasons include a code, message, and optional related-record link. `message` can be a validation-message array. `x-request-id` is included on responses.

Key workflow routes:

| Action                                      | Route                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Create/edit/safely delete commercial load   | `POST /loads`, `PATCH/DELETE /loads/:id`                                           |
| Dispatch to an existing or new trip         | `POST /loads/:id/dispatch` with `{ tripId }` or `{ newTrip: {...} }`               |
| Reassign/remove before execution            | `POST /loads/:id/reassign`, `DELETE /loads/:id/dispatch`                           |
| Create/update planned trip                  | `POST /trips`, `PATCH /trips/:id`                                                  |
| Start trip                                  | `POST /trips/:id/start` with optional `startDate`, `startOdometer`                 |
| Complete trip                               | `POST /trips/:id/complete` with required `endDate`, `endOdometer`                  |
| Correct recorded odometers                  | `PATCH /trips/:id/odometers` with `startOdometer` and completed-trip `endOdometer` |
| Add/remove trip load                        | `POST /trips/:id/loads`, `DELETE /trips/:id/loads/:loadId`                         |
| Confirm one delivery while trip continues   | `POST /trips/:id/loads/:loadId/deliver`                                            |
| Record linked operational cost              | `POST /fuel`, `POST /maintenance` (`partsOnly` creates only an expense)            |
| Cancel load/trip with a reason              | `POST /loads/:id/cancel`, `POST /trips/:id/cancel`                                 |
| Issue or permanently delete an invoice      | `POST /invoices/:id/send`, `DELETE /invoices/:id`                                 |
| Receive money                               | `POST /payments` or `POST /invoices/:id/payments`                                  |
| Permanently delete a payment | `DELETE /payments/:id`                                         |
| Draft/approve/pay/void settlement           | `POST /settlements`, `POST /settlements/:id/approve`, `/pay`, `/void`              |
| Calculate profitability                     | `GET /profitability/overview`, `/trips/:id`, `/trucks/:id`, `/customers/:id`       |

Invoice deletion permanently removes the invoice, its line items, and all its payments in one audited transaction. Other resources follow their own deletion policies. Deactivation, cancellation, archival, and cost voiding use separate audited workflows. Invoices can be deleted in any status after confirmation and have no void state. Payments belong to exactly one invoice; individual payment deletion recalculates invoice balances and load statuses. Per-diem edits are locked once reserved or paid. Document deletion retains stored files. See the [record lifecycle policy and deployment notes](docs/record-lifecycle.md).

## Migrations, testing, and production build

```bash
# After editing prisma/schema/*.prisma:
npm run prisma:migrate -- --name describe_change
npm run prisma:generate

# Apply checked-in migrations in another environment:
npm run prisma:deploy

npm run lint
npm run typecheck
npm test
npm run build
npm run start:prod
```

The initial migration includes hand-written active-assignment indexes, financial check constraints and deferred payment-budget triggers. Preserve applicable constraints when adding migrations; Prisma's schema does not express all of them.

Integration and HTTP tests use real PostgreSQL and refuse a database name that does not end in `_test`. Tests create independent tenants; they do not truncate the development database.

```bash
docker compose exec postgres createdb -U haulledger haulledger_test
export TEST_DATABASE_URL='postgresql://haulledger:local-dev-only@localhost:55432/haulledger_test'
DATABASE_URL="$TEST_DATABASE_URL" npm run prisma:deploy
npm run test:integration
npm run test:e2e
```

Existing unit tests cover commercial stop requirements, money rounding, reimbursement/recovery, settlement signs, payment bounds, JWT verification, invoice aging. Database tests cover transaction rollback, tenant FKs, concurrent number generation/dispatch, source reservations, billing, ledger linkage, and financial reporting. HTTP tests cover Swagger boot, validation, role enforcement, CORS, authentication, safe errors and rate limiting.

Before deploying, configure the identity provider, provision the tenant/subjects, use managed database credentials and backups, apply migrations, and intentionally choose whether Swagger is enabled. This repository does not provision external services or claim jurisdictional tax or payroll compliance.

## Future reporting

IFTA preparation/reporting is deferred from the MVP. Trip odometers, dates, fuel types, gallons, purchase locations, and fuel-to-expense links remain operational source data. Future jurisdiction reporting will require an independent source of measured jurisdiction mileage.

The retired `TripJurisdictionMileage` model had no consumers outside IFTA; its
quarter-bound mock records and dedicated API were removed. The generic telematics
provider contract remains available for future integrations.

The removal migration preserves historical migrations and drops only the three
retired tables. It refuses to proceed if filing snapshots or mileage outside the
known development seed company exist. Before applying it to another database,
inspect and export those tables with `pg_dump --data-only` and verify the export.
If the guard fires, preserve the database and plan an explicit archival migration;
do not reset the database or delete records to bypass the guard.
