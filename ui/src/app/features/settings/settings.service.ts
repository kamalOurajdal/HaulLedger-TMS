import { Injectable } from '@angular/core';
import type { AuthUser } from '../../core/auth/auth-store';
import type { Page } from '../../data-access/http/api-client';
import { FeatureService } from '../../data-access/http/feature-service';
import type { DriverDefaults } from '../drivers/drivers.models';
import type { Company } from './settings.models';

@Injectable({ providedIn: 'root' })
export class SettingsService extends FeatureService<Company> {
  constructor() {
    super('settings');
  }
  async setDriverDefaults(value: DriverDefaults) {
    await this.auth.updateCompany(value);
  }
  team() {
    return this.read<Page<AuthUser>>('users', { pageSize: 100 });
  }
}
