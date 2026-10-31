import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { Invoice } from './invoices.models';
import { InvoicesService } from './invoices.service';

@Component({
  selector: 'app-invoices',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './invoices.html',
})
export class Invoices extends ResourcePageBase<
  Invoice,
  ObservableValue<ReturnType<InvoicesService['stats']>>
> {
  constructor() {
    super(AppRessource.INVOICES, inject(InvoicesService));
  }
}
