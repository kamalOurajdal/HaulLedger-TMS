import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
import { MaintenanceService } from '../maintenance.service';
@Component({
  selector: 'app-maintenance-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: MaintenanceService }],
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: '../../expenses/expense-form/expense-form.html',
})
export class MaintenanceForm extends ExpenseForm {}
