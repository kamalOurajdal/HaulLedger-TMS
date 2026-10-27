import { Injectable, inject } from '@angular/core';
import { AuthUser } from '../../core/auth/auth-store';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { DriverDefaults } from '../drivers/drivers.models';

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly api = inject(ApiClient);

  setDriverDefaults(value: DriverDefaults) {
    return this.api.patch<import('../settings/settings.models').Company>(
      'companies/current',
      value,
    );
  }
  team() {
    return this.api.get<Page<AuthUser>>('users', { pageSize: 100 });
  }
}
