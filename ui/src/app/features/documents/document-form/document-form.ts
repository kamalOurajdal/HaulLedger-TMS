import { Component } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { RecordForm } from '../../../shared/forms/record-form';
import { documentsFormSections } from '../documents.form-fields';
@Component({
  selector: 'app-document-form',
  imports: [FormFields, FormShell],
  templateUrl: './document-form.html',
})
export class DocumentForm extends RecordForm {
  file = '';

  constructor() {
    super(documentsFormSections());
  }

  upload(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }

  protected override async saveRecord() {
    if (!this.file) throw Error('Choose a document.');
    throw Error('File storage is not configured. Document uploads are unavailable.');
  }
}
