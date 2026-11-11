import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { InvoicesActions } from './invoices-actions';
import { Invoice } from './invoices.models';
import { InvoicesService } from './invoices.service';

@Component({
  providers: [InvoicesActions],
  selector: 'app-invoices-table',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,

    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './invoices-table.html',
})
export class InvoicesTable extends ResourceTableBase<Invoice> {
  readonly rowActions = inject(InvoicesActions);
  readonly invoicesTableActions = this.rowActions.invoicesTableActions;

  constructor() {
    super(AppRessource.INVOICES, inject(InvoicesService));
  }

  readonly commands = inject(ActionsService);
}
