import { Component, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { injectDialogFormContext } from '../../../shared/forms/dialog-form-context';
import { loadsFormSections } from '../loads.form-fields';
import { LoadsService } from '../loads.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-assign-load',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class AssignLoadForm {
  readonly actions = inject(ActionsService);
  readonly dialog = injectDialogFormContext();
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    loadId: ['', Validators.required],
  });
  readonly sections = loadsFormSections();
  readonly wizard = inject(FormWorkflow);

  constructor() {
    this.wizard.init(this.form, this.sections);
  }

  readonly saveLabel = 'Save';

  private readonly service = inject(LoadsService);

  save() {
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      await firstValueFrom(
        this.service
          .dispatchToTrip(value.loadId, this.dialog.context)
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, `${this.dialog.title} saved.`);
  }
}
