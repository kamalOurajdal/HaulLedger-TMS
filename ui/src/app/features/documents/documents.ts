import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { DocumentsService } from './documents.service';

import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { DocumentRecord } from './documents.models';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: DocumentsService }],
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
  data = inject(DocumentsService);
  a = inject(ActionsService);
  mode = 'List';
  query = signal('');
  status = signal('');
  reviewOpen = false;
  current: DocumentRecord | null = null;
  editType: DocumentRecord['type'] = 'OTHER';
  saving = signal(false);
  error = signal('');
  types = [...DOCUMENT_TYPES];
  statuses = [...DOCUMENT_STATUSES];
  needsReview = computed(() => this.data.documents().filter((d) => d.status === 'UPLOADED').length);
  filtered = computed(() => this.data.documents());
  columns: Column[] = [
    { field: 'fileName', label: 'Document' },
    { field: 'type', label: 'Type' },
    { field: 'createdAt', label: 'Date', type: 'date' },
    {
      field: 'tripId',
      idField: 'tripId',
      label: 'Trip',
      type: 'link',
      route: '/trips',
      filter: false,
    },
    {
      field: 'loadId',
      idField: 'loadId',
      label: 'Load',
      type: 'link',
      route: '/loads',
      filter: false,
    },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  open(d: DocumentRecord) {
    this.current = d;
    this.editType = d.type;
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
