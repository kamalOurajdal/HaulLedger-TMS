import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { InvoiceEditor } from './invoice-editor/invoice-editor';
import { InvoicesService } from './invoices.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { InvoicesTable } from './invoices-table';
@Component({
  selector: 'app-invoices',
  imports: [
    InvoicesTable,

    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
  ],
  templateUrl: './invoices.html',
})
export class Invoices extends ResourceStatisticsBase<
  ObservableValue<ReturnType<InvoicesService['stats']>>
> {
  readonly InvoiceEditor = InvoiceEditor;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.INVOICES, inject(InvoicesService));
  }
}
