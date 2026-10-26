import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateDriverInput, Driver, UpdateDriverInput } from './drivers.models';

@Injectable({ providedIn: 'root' })
export class DriversService extends FeatureService<Driver> {
  constructor() {
    super('drivers');
  }
  create(input: CreateDriverInput) {
    return this.command<Driver>('POST', 'drivers', input);
  }
  update(id: string, input: UpdateDriverInput) {
    return this.command<Driver>('PATCH', 'drivers/' + id, input);
  }
  createDriver(input: CreateDriverInput) {
    return this.create(input);
  }
  updateDriver(id: string, input: UpdateDriverInput) {
    return this.update(id, input);
  }
}
