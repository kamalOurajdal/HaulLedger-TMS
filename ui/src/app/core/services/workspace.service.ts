import { Injectable, computed, inject } from '@angular/core';
import { AuthStore } from '../auth/auth-store';
export { money } from '../../domain/utils/money';
/** Company context for the application shell. Records belong to feature services. */
@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  readonly auth = inject(AuthStore);
  readonly company = computed(() => this.auth.company());
  readonly user = computed(() => this.auth.user());
}
