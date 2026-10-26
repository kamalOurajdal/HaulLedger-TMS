import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateCustomerInput, Customer, UpdateCustomerInput } from './customers.models';

@Injectable({ providedIn: 'root' })
export class CustomersService extends FeatureService<Customer> {
  constructor() {
    super('customers');
  }
  create(input: CreateCustomerInput) {
    return this.command<Customer>('POST', 'customers', input);
  }
  update(id: string, input: UpdateCustomerInput) {
    return this.command<Customer>('PATCH', 'customers/' + id, input);
  }
  addCustomer(input: CreateCustomerInput) {
    return this.create(input);
  }
  saveCustomerNotes(id: string, notes: string) {
    return this.update(id, { notes });
  }
}
