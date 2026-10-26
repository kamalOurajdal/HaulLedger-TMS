import { Injectable, inject } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiClient } from '../../data-access/http/api-client';
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private api = inject(ApiClient);
  readonly auth = inject(AuthStore);
  async save(step: number, value: Record<string, unknown>) {
    await this.api.command('POST', 'companies/current/onboarding', { step, ...value });
    await this.auth.reload();
  }
}
