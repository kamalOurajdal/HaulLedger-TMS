import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type {
  CreateMaintenanceInput,
  MaintenanceRecord,
  UpdateMaintenanceInput,
} from './maintenance.models';

@Injectable({ providedIn: 'root' })
export class MaintenanceService extends FeatureService<MaintenanceRecord> {
  constructor() {
    super('maintenance');
  }
  create(input: CreateMaintenanceInput) {
    return this.command<MaintenanceRecord>('POST', 'maintenance', input);
  }
  update(id: string, input: UpdateMaintenanceInput) {
    return this.command<MaintenanceRecord>('PATCH', 'maintenance/' + id, input);
  }
  addMaintenance(input: CreateMaintenanceInput) {
    return this.create(input);
  }
}
