import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SelectModule } from 'primeng/select';
import { Component, inject, signal, computed } from '@angular/core';
import { DrawerModule } from 'primeng/drawer';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { DocumentRecord } from '../../core/models/models';
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '../../core/config/domain-options';
@Component({
  selector: 'app-documents',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
    DrawerModule,
  ],
  templateUrl: './documents.html',
})
export class Documents {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status(),
  }));
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  mode = 'List';
  query = signal('');
  status = signal('');
  reviewOpen = false;
  current: DocumentRecord | null = null;
  editType = '';
  editVendor = '';
  editLocation = '';
  saving = signal(false);
  error = signal('');
  editDate = '';
  editAmount = 0;
  editTruck = '';
  editLoad = '';
  gallons = 118.62;
  price = 3.39;
  trucks = this.data.trucks().map((t) => t.name);
  loads = this.data.loads().map((l) => l.id);
  types = [...DOCUMENT_TYPES];
  statuses = [...DOCUMENT_STATUSES];
  needsReview = computed(() => this.data.documents().filter((d) => d.status === 'UPLOADED').length);
  filtered = computed(() => this.data.documents());
  columns: Column[] = [
    { field: 'name', label: 'Document' },
    { field: 'type', label: 'Type' },
    { field: 'date', label: 'Date', type: 'date' },
    { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
    { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'truck', label: 'Truck', type: 'truck' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  open(d: DocumentRecord) {
    this.current = d;
    this.editType = d.type;
    this.editVendor = d.vendor;
    this.editDate = d.date;
    this.editAmount = d.amount;
    this.editTruck = d.truck;
    this.editLoad = d.loadId ?? '';
    this.reviewOpen = true;
  }
  async save() {
    if (this.saving() || !this.current) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.data.updateDocument(this.current.id, { type: this.editType, status: 'VERIFIED' });
      this.reviewOpen = false;
      this.a.notify('Document metadata reviewed.');
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
