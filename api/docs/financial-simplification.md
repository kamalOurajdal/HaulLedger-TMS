# Financial reporting

Loads supply commercial revenue through `rate`. They retain customers, stops, dispatch, invoices, documents, and estimated route mileage.

Trip Margin is the sum of assigned, non-cancelled load rates minus expenses explicitly associated with that trip and supported driver pay. Fuel and maintenance are operational records linked to expenses, so their amounts are never added a second time. Company overhead and historical per-mile allowances are excluded from Trip Margin.

Confirmed, approved/paid settlement load-pay lines are summed for the trip. Until any such lines exist, the driver's supported pay method estimates the entire trip. Partial confirmation is flagged and uses only the confirmed amount; unsupported pay methods are flagged for confirmation. Approved/settled per diem entries are included once. Reimbursement and deduction settlement lines do not create new operating costs.

Company Operating Result is commercial load revenue minus every non-archived expense and driver costs. Direct trip expenses, asset expenses without a trip, and business expenses without a trip or asset partition the expense ledger. Fuel spend is a subset of those expenses. Driver pay includes trip pay, other approved earnings, and approved/settled per diem. Customer analytics show revenue, load count, average rate, estimated revenue per mile, and invoice balances.

Reports default to all dates. The date range uses load creation dates for company/customer revenue, transaction dates for ledger expenses and per diem, and trip start dates for trip pay/mileage. Trip and truck performance includes the full direct costs of trips starting in the period; standalone asset costs use the expense date. Date-filtered company and trip views therefore answer different questions and are not accounting-period reconciliations.

## Migration and recovery

Migration `20261028223000_simplify_financial_costs` retains every expense and operational transaction. Existing trip associations take precedence. A former load association moves to a trip only when a single retained assignment exists and matches the specified assets/driver. Otherwise, the expense remains associated with its assets or the company. It removes obsolete cost-sharing tables, fields, settings, and their budget triggers, retaining payment-allocation constraints.

Before applying this migration to another database, take a full PostgreSQL backup with `pg_dump` and keep it outside the repository with restricted permissions. It must include companies, expenses, fuel transactions, saved expense cost shares, trip assignments, and segment-load records. Original associations and saved shares can be recovered from that backup if needed; financial amounts are retained in the application.

For the local development database, the affected records were exported before migration to `/home/kamal/.codex/backups/haulledger/financial-simplification-1793226015387.json` (owner-readable only). After migration, all 70 expenses retained their exact amounts (26,239.00 total), and all 19 fuel transactions remained (6,826.00 total). One expense gained a trip association; 19 former load associations had no matching trip and were retained only in the backup. No historical migrations were edited.
