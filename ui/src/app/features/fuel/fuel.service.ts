import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateFuelInput, FuelTransaction, UpdateFuelInput } from './fuel.models';

@Injectable({ providedIn: 'root' })
export class FuelService extends FeatureService<FuelTransaction> {
  constructor() {
    super('fuel');
  }
  create(input: CreateFuelInput) {
    return this.command<FuelTransaction>('POST', 'fuel', input);
  }
  update(id: string, input: UpdateFuelInput) {
    return this.command<FuelTransaction>('PATCH', 'fuel/' + id, input);
  }
  addFuel(input: CreateFuelInput) {
    return this.create(input);
  }
}
