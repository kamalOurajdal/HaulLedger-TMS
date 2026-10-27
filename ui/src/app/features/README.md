# Feature data ownership

Each registered feature has a root-provided service that calls `ApiClient` and returns cold RxJS Observables. Services have no row caches, route state, or refresh side effects. `ApiClient` is the only HTTP wrapper.

Screens own `toSignal` subscriptions, loading/error state, filters, pagination, and refresh. Filters debounce for 350ms and `switchMap` cancels replaced requests. List and stats streams are separate, so paging does not refetch statistics. Detail tabs subscribe when opened and retain their own page until the parent id, company, or refresh changes.

Tables, pagers, and related panels accept data and emit UI events. Dropdowns receive explicit callbacks to the owning feature service and request options when opened. Embedded API objects supply display labels without a record graph. Company and user context come directly from `AuthStore`.

After commands, the saving screen refreshes its own data. Dialog completion emits a UI notification which mounted screens may subscribe to; there is no active resource or shared workspace repository.
