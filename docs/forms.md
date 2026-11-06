# Shared form behavior

Dialog forms extend `ActionForm` in `ui/src/app/shared/forms/action-form.ts`.
Each child defines its typed `form`, its `sections`, and `saveRecord()`.
The parent supplies `actions`, `wizard`, `save()`, and `execute(request)`.

- Bind the form shell to `wizard`, call `save()` on submit, and `actions.close()` on cancel.
- Keep payload conversion, business validation, and service calls in `saveRecord()`.
- Use `execute(request)` for HTTP requests so closing the form unsubscribes them.
- Override `successMessage` for a custom notification and `canSave()` to block saving while loading.
- Call `super()` first if the child has a constructor.

`RecordForm` extends `ActionForm` for forms whose controls come from field definitions.
It builds controls and validators from `actionSections`, converts loaded dates and numbers,
and exposes loading and error state. Call `loadRecord(request, mapValues)` from the child
constructor when editing. These children also implement `saveRecord()`.

Keep feature-specific fields, permissions, option loaders, and payloads in each child.
Embedded editors and settings forms with their own save destination do not use the dialog
base: saving those must not close the current action dialog.
