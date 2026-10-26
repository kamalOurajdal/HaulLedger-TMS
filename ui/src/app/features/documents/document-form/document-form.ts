import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { DocumentsService } from '../documents.service';
@Component({
  selector: 'app-document-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: DocumentsService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class DocumentForm extends RecordForm {
  private service = inject(DocumentsService);
  protected override async persist(values: ActionValues) {
    if (!this.file) throw Error('Choose a document.');
    throw Error('File storage is not configured. Document uploads are unavailable.');
  }
}
