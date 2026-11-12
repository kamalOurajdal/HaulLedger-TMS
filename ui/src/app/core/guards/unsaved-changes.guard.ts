import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ActionsService } from '../services/actions.service';
export const unsavedChangesGuard: CanDeactivateFn<unknown> = () => {
  const actions = inject(ActionsService);
  if (!actions.dialogOpen() || !actions.dirtyCheck?.()) return true;
  const confirmation = inject(ConfirmationService);
  return new Promise<boolean>((resolve) =>
    confirmation.confirm({
      header: 'Unsaved changes',
      message: 'Discard unsaved changes?',
      acceptLabel: 'Discard',
      rejectLabel: 'Keep editing',
      accept: () => {
        actions.dirtyCheck = null;
        actions.dialogOpen.set(false);
        resolve(true);
      },
      reject: () => resolve(false),
    }),
  );
};
