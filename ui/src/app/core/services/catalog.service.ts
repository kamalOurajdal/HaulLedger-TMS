import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { Customer, Vendor, Truck, Trailer, DocumentRecord } from '../../domain/models/models';
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private data = inject(WorkspaceState);
  addTruck(row: Truck) {
    if (!row.name.trim() || this.data.trucks().some((t) => t.name === row.name))
      throw Error('Enter a unique truck unit number.');
    this.data.trucks.update((rows) => [...rows, row]);
  }
  addTrailer(row: Trailer) {
    if (!row.unitNumber.trim() || this.data.trailers().some((t) => t.unitNumber === row.unitNumber))
      throw Error('Enter a unique trailer unit number.');
    this.data.trailers.update((rows) => [...rows, row]);
  }
  addCustomer(row: Customer) {
    if (!row.name.trim()) throw Error('Enter a customer name.');
    this.data.customers.update((rows) => [...rows, row]);
  }
  addVendor(row: Vendor) {
    if (!row.name.trim()) throw Error('Enter a vendor name.');
    this.data.vendors.update((rows) => [...rows, row]);
  }
  addDocument(row: DocumentRecord) {
    this.data.documents.update((rows) => [row, ...rows]);
  }
  updateDocument(id: string, patch: Partial<DocumentRecord>) {
    this.data.documents.update((rows) =>
      rows.map((d) => (d.id === id ? { ...d, ...patch, id } : d)),
    );
  }
  confirmExtraction(id: string, field: string) {
    this.data.inbox.update((rows) =>
      rows.map((i) =>
        i.id === id
          ? {
              ...i,
              extraction: i.extraction?.map((f) =>
                f.field === field ? { ...f, confirmed: true } : f,
              ),
            }
          : i,
      ),
    );
  }
  setInboxStatus(id: string, status: string) {
    this.data.inbox.update((rows) => rows.map((i) => (i.id === id ? { ...i, status } : i)));
  }
  removeInbox(id: string) {
    this.data.inbox.update((rows) => rows.filter((i) => i.id !== id));
  }
  approveExpense(id: string) {
    this.data.expenses.update((rows) =>
      rows.map((e) => (e.id === id ? { ...e, status: 'Approved' } : e)),
    );
  }
  saveCustomerNotes(id: string, notes: string) {
    this.data.customers.update((rows) => rows.map((c) => (c.id === id ? { ...c, notes } : c)));
  }
  swapCategories(a: string, b: string) {
    const left = this.data.expenseCategories().find((c) => c.id === a),
      right = this.data.expenseCategories().find((c) => c.id === b);
    if (!left || !right) return;
    this.data.expenseCategories.update((rows) =>
      rows.map((c) =>
        c.id === a
          ? { ...c, sortOrder: right.sortOrder }
          : c.id === b
            ? { ...c, sortOrder: left.sortOrder }
            : c,
      ),
    );
  }
}
