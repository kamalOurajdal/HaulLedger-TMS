# Resource actions

Each resource page declares `TableAction<Resource>[]` beside its other page configuration and passes it to `<app-data-table [actions]="…">`. Related tables on detail pages also receive explicit arrays. The table renders a three-dot trigger with a popover of labeled action buttons. It does not infer actions from the resource name or inject application services.

`TableAction<T>` is exported beside `Column<T>` in `ui/src/app/shared/components/data-table.ts`. An action contains an icon, tooltip, optional severity/variant, allowed roles, row visibility/disabled callbacks, and an `onClick(row)` handler. Give each action a descriptive tooltip; the popover uses it as the visible and accessible label. Detail-page inline buttons use it as their tooltip. Actions are tracked by object identity because different actions can share an icon.

`HasAccessPipe` checks the current `AuthStore.user().role`. Missing or empty `allowedRoles` permits any user; an explicit list requires a matching role. The pipe rechecks after login, logout, or a role change even when the action array stays unchanged. Use `allowedRoles` for RBAC and `visible(row)` for business conditions. The API remains authoritative for permissions and valid transitions.

Pages call their resource data services directly. Shared `ActionsService` handles form dialogs, confirmations, mutation notifications, duplicate submission protection, and the `saved` event. Delete/cancel buttons use its record confirmation state, rendered by `RecordActionDialog`, to preserve cancellation reasons, trip end readings, maintenance expense details, and server rejection messages. The former lifecycle repository and action registry are gone; the service sends requests to the existing API endpoints.

Load and trip action arrays live in their pages. Shared pure predicates in `load-rules.ts` and `trip-rules.ts` describe business eligibility and are also used by execution forms. Trip execution/removal selection is owned by each page and cleared on company changes. Resource base classes continue refreshing on `ActionsService.saved`.

Document upload remains unavailable until file storage is configured; existing upload controls display that explanation. No API endpoints or dependencies were added.
