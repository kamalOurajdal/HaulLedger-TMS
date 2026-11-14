import { Component, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';

import { ActionsService } from '../../../core/services/actions.service';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { documentsFormSections } from '../documents.form-fields';

@Component({
  providers: [FormWorkflow],
  selector: 'app-document-form',
  imports: [FormFields, FormShell],
  templateUrl: './document-form.html',
})
export class DocumentForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<
    ReturnType<DocumentForm['form']['getRawValue']> & {}
  >();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    type: ['', Validators.required],
    tripId: [''],
    loadId: [''],
  });
  readonly sections = documentsFormSections();
  readonly wizard = inject(FormWorkflow);

  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode === FormMode.Create && this.dialogData.values) {
      this.form.patchValue(this.dialogData.values, { emitEvent: false });
    }
  }

  readonly saveLabel = 'Save';

  file = '';

  upload(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }

  save() {
    return this.wizard.submit(async () => {
      if (!this.file) throw Error('Choose a document.');
      throw Error('File storage is not configured. Document uploads are unavailable.');
    }, 'Record saved.');
  }
}
