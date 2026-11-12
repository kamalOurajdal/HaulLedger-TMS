import { Component, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { DynamicDialogConfig } from 'primeng/dynamicdialog';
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
  readonly dialogData = inject(DynamicDialogConfig<{ tripId: string }>, { optional: true })?.data;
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
          .dispatchToTrip(value.loadId, this.dialogData?.tripId ?? '')
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Load assigned.');
  }
}
