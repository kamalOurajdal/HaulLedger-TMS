import { Component, inject } from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { ActionsService } from '../services/actions.service';
import { LoadForm } from '../../features/loads/load-form/load-form';
import { DriverForm } from '../../features/drivers/driver-form';
import { DispatchLoad } from '../../features/loads/dispatch-load/dispatch-load';
import { ExpenseForm } from '../../features/expenses/expense-form';
import { InvoiceEditor } from '../../features/invoices/invoice-editor';
import { SettlementForm } from '../../features/settlements/settlement-form';
import { ActionForm } from './action-form';
@Component({
  selector: 'app-action-dialog',
  imports: [
    DialogModule,
    SkeletonModule,
    LoadForm,
    DriverForm,
    DispatchLoad,
    ExpenseForm,
    InvoiceEditor,
    SettlementForm,
    ActionForm,
  ],
  templateUrl: './action-dialog.html',
})
export class ActionDialog {
  a = inject(ActionsService);
}
