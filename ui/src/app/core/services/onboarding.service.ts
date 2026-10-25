import { Injectable, inject } from '@angular/core';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { AuthStore } from '../auth/auth-store';
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private repository = inject(WorkspaceRepository);
  readonly auth = inject(AuthStore);
  async save(step: number, value: Record<string, unknown>) {
    await this.repository.command('POST', 'companies/current/onboarding', { step, ...value });
    await this.auth.reload();
  }
}
