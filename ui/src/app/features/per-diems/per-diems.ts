import { FormMode } from '../../shared/forms/form-dialog-data';
import { PerDiemForm } from './per-diem-form/per-diem-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { SHARED } from '../../shared/components/ui';
import { PerDiemStatus } from './per-diems.models';

import { PerDiemsTable } from './per-diems-table';
@Component({
  selector: 'app-per-diems',
  imports: [PerDiemsTable, CommonModule, FormsModule, ...SHARED, ButtonModule, InputTextModule],
  templateUrl: './per-diems.html',
})
export class PerDiems {
  readonly PerDiemForm = PerDiemForm;
  readonly FormMode = FormMode;
  readonly actionsService = inject(ActionsService);
  readonly commands = this.actionsService;
  readonly resource = AppRessource.PER_DIEMS;
  readonly refreshTick = signal(0);
  readonly tableQuery = signal({});
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }

  readonly perDiemStatus = PerDiemStatus;
  readonly canManage = computed(() => this.commands.canManage(this.resource));
  private readonly today = new Date();
  private readonly day = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  readonly initialFilters = {
    date: {
      value: this.day(new Date(this.today.getFullYear(), this.today.getMonth(), 1)),
      end: this.day(this.today),
    },
  };
}
