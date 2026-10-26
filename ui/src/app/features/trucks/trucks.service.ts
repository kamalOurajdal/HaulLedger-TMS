import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateTruckInput, Truck, UpdateTruckInput } from './trucks.models';

@Injectable({ providedIn: 'root' })
export class TrucksService extends FeatureService<Truck> {
  constructor() {
    super('trucks');
  }
  create(input: CreateTruckInput) {
    return this.command<Truck>('POST', 'trucks', input);
  }
  update(id: string, input: UpdateTruckInput) {
    return this.command<Truck>('PATCH', 'trucks/' + id, input);
  }
  addTruck(input: CreateTruckInput) {
    return this.create(input);
  }
  saveTruck(id: string, input: UpdateTruckInput) {
    return this.update(id, input);
  }
}
