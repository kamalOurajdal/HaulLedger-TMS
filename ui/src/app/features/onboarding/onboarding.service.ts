import { Injectable, inject } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiClient } from '../../data-access/http/api-client';
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private api = inject(ApiClient);
  readonly auth = inject(AuthStore);
  save(step: number, value: Record<string, unknown>) {
    return this.api.post('companies/current/onboarding', { step, ...value });
  }
}
