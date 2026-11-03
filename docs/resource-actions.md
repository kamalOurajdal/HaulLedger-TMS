# Load and trip actions

`LifecycleActionsService.actionMenuItems` builds menus from typed definitions and registered handlers. It filters visibility and permission predicates, disables busy actions, marks destructive commands, and rechecks permissions when a menu command runs. `LoadAction`, `TripAction`, `TripStatus`, `TripLoadStatus`, and `LifecycleAction` are uppercase enums. Resources use `AppRessource`. Lifecycle HTTP paths and response eligibility keys remain lowercase through an explicit transport mapping.

Policies live in `features/loads/load-actions.ts` and `features/trips/trip-actions.ts`. `ResourceActionsService` registers the actual dialogs and commands, using `ActionsService` for confirmations, notifications, duplicate submission protection, and the saved event. Cancellation and deletion continue through the existing lifecycle dialog/repository, including server rejection details. Known prohibited deletion/cancellation states are omitted from load/trip menus. Backend eligibility and transition checks remain authoritative.

Both list pages pass typed row callbacks to `DataTable`; both detail pages compute menus from the current record. Related tables use the same policies through the existing resource adapter. The base classes refresh on the saved event and cancel obsolete reads with `switchMap`.

## Supported operations

- Loads: view, edit an undispatched draft/available load, assign to a trip, remove an assignment before its trip starts, record delivery during execution, create an eligible invoice, duplicate, cancel, and existing eligible deletion/history operations.
- Trips: view, edit, assign driver or truck/trailer through the trip editor, add/remove loads, dispatch, start, complete, cancel, and existing eligible deletion/history operations. Existing expense/fuel commands remain available.
- Trip edits after starting permit notes only. Finalized trips cannot be edited. Start and completion reuse the odometer/date dialog and existing `/start` and `/complete` commands. Completion may deliver remaining freight, as implemented by the backend; a trip with an explicitly empty load collection can start and complete without freight.
- Load assignment policies use the API's `assignment` projection and also accept `tripLoad_load` on embedded/legacy records. Unknown parent-trip state hides delivery/removal. Invoice creation requires the server's `canInvoice` and rejects retained invoice relationships when present. Loads currently do not return lifecycle eligibility; cancellation falls back to status/assignment checks and is revalidated by the existing cancellation endpoint.

## Missing integration

- POD/document upload is omitted: `ActionsService.open('Upload Document')` currently reports that file storage is not configured. `LoadAction.UPLOAD_POD` has no registered handler. When upload is implemented, add a definition using delivery status and retained `document_load` relationships, plus the real upload handler.
- The trip update DTO does not accept null trailer IDs or dates. Replacing an assignment/date is supported; clearing an existing trailer or planned start date is rejected explicitly by the editor instead of silently retaining it.

No endpoints or dependencies were added. New resource integrations can provide enum IDs, typed definitions, and a `Partial<Record<ActionEnum, handler>>` registration to the existing lifecycle menu builder.
