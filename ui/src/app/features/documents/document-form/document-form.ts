import { Component } from '@angular/core';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { RecordForm } from '../../../shared/forms/record-form';
import { documentsFormSections } from '../documents.form-fields';
@Component({
  selector: 'app-document-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class DocumentForm extends RecordForm {
  constructor() {
    super(documentsFormSections());
  }

  protected override async saveRecord() {
    if (!this.file) throw Error('Choose a document.');
    throw Error('File storage is not configured. Document uploads are unavailable.');
  }
}
