# HaulLedger

A frontend-only trucking operations and profitability prototype for owner-operators and small U.S. fleets. Built with the project's existing Angular 22.2.3 and PrimeNG 22.1.2 packages.

## Run locally

Use Node 24.22.0 (already specified in `.nvmrc`). The installed Angular CLI requires Node 22.22.3+, 24.15.0+, or 26+; Node 24.13.1 is too old.

```bash
cd ui
nvm use
npm start
```

Open http://localhost:4200. The root redirects to `/dashboard`.

If you're already in the `ui` directory, omit `cd ui`. Dependencies are already installed in this workspace; use `npm ci` for a fresh checkout.

```bash
npm run build
npm test -- --watch=false
```

## Explore the prototype

- **Overview:** revenue, estimated profit, mileage economics, load performance, fleet status, and attention items.
- **Loads:** searchable and sortable table, saved status views, advanced filters, pagination, load detail tabs, and a sample offer analyzer.
- **Inbox:** messages, documents, and receipts with simulated extraction, review, and matching.
- **Expenses and documents:** connected load expenses, receipt review, upload dialogs, and editable extraction fields.
- **Fleet:** truck performance and detail tabs, driver profiles, and maintenance schedules/history.
- **Finance:** filtered profitability, invoice status updates, and report previews.
- **Workspace:** simulated integration management, company settings, cost model, preferences, team, billing, and six-step onboarding.

Global search, quick add, notifications, collapsible desktop navigation, mobile navigation, and light/dark themes are available throughout the application. Tables scroll horizontally on small screens so financial data remains accessible.

## Demo behavior

The mock store starts with 12 loads, 4 trucks, 4 drivers, 25 expenses, 15 documents, 8 service records, 8 payments, and 5 inbox items. New loads, expenses, trucks, drivers, documents, and service records update in-memory data. A new expense linked to a load reduces that load's estimated profit. Invoice and delivery actions use confirmation dialogs.

Reloading the application resets operational data. Theme preference is kept locally. Settings and onboarding simulate saves/completion; they do not provision a company or change the analyzer's sample cost model.

Dashboard summary figures are illustrative period snapshots, while list and profitability totals use the mock records. Report period selection previews a period label over sample records. The analyzer uses a fixed sample distance and cost history; changing the offer rate recalculates estimated profit.

No authentication provider, backend, external APIs, Telegram connection, OCR/AI, payment processing, or file processing is implemented. Uploads retain a filename only, and document previews are illustrative. Export and team invite actions show demo feedback.

## Structure

- `src/app/core/layout/`: application navigation and header
- `src/app/core/models/`: typed domain records and form fields
- `src/app/core/services/`: in-memory data and shared dialog actions
- `src/app/shared/components/`: reusable headers, stats, status tags, charts, tables, and dialogs
- `src/app/features/`: lazy-loaded route components and their templates
- `src/app/mock/`: reusable fictional seed records
- `src/styles.css`: design tokens, light/dark themes, and responsive layouts

The charts are responsive SVG components: Chart.js was not installed, so no chart dependency was added. Angular client rendering is used for the mock workspace, with the existing build/server scaffold retained. Primary add dialogs load on demand. The initial bundle warning threshold is 950 kB, with the existing 1 MB hard limit retained.

Automated tests cover every route, root redirect, invalid detail URLs, duplicate/new load validation, and the expense-to-load profit update.
