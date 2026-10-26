import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateVendorInput, UpdateVendorInput, Vendor } from './vendors.models';

@Injectable({ providedIn: 'root' })
export class VendorsService extends FeatureService<Vendor> {
  constructor() {
    super('vendors');
  }
  create(input: CreateVendorInput) {
    return this.command<Vendor>('POST', 'vendors', input);
  }
  update(id: string, input: UpdateVendorInput) {
    return this.command<Vendor>('PATCH', 'vendors/' + id, input);
  }
  addVendor(input: CreateVendorInput) {
    return this.create(input);
  }
  saveVendorNotes(id: string, notes: string) {
    return this.update(id, { notes });
  }
}
