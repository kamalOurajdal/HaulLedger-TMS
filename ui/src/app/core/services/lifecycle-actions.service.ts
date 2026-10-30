import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
import {
  LifecycleAction,
  LifecycleInput,
  LifecycleReason,
  LifecycleRecord,
  LifecycleResource,
  lifecycleLabels,
  lifecycleResources,
} from '../../domain/models/lifecycle';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from './actions.service';

interface Selection {
  resource: LifecycleResource;
  record: LifecycleRecord;
  label: string;
  action?: LifecycleAction;
}
@Injectable({ providedIn: 'root' })
export class LifecycleActionsService {
  private readonly repository = inject(LifecycleRepository);
  private readonly actions = inject(ActionsService);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  readonly selection = signal<Selection | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly serverReasons = signal<LifecycleReason[]>([]);
  private readonly tenantChange = effect(() => {
    this.auth.company();
    this.selection.set(null);
  });
  readonly title = computed(() => {
    const selected = this.selection();
    return selected
      ? selected.action
        ? selected.action === 'delete' && !selected.record.lifecycle?.delete?.allowed
          ? `Cannot delete ${selected.label}`
          : `${lifecycleLabels[selected.action]} ${selected.label}?`
        : `History and action eligibility · ${selected.label}`
      : '';
  });
  readonly reasons = computed(() => {
    const selected = this.selection();
    if (!selected) return [];
    if (this.serverReasons().length) return this.serverReasons();
    return selected.action
      ? (selected.record.lifecycle?.[selected.action]?.reasons ?? [])
      : Object.entries(selected.record.lifecycle ?? {}).flatMap(([action, value]) =>
          value?.allowed
            ? []
            : (value?.reasons ?? []).map((reason) => ({
                ...reason,
                message: `${lifecycleLabels[action as LifecycleAction]}: ${reason.message}`,
              })),
        );
  });
  canManage(resource: LifecycleResource) {
    const role = this.auth.user()?.role;
    if (role === 'OWNER' || role === 'ADMIN') return true;
    const area = lifecycleResources[resource].area;
    return (
      (role === 'DISPATCHER' && ['dispatch', 'documents'].includes(area)) ||
      (role === 'ACCOUNTANT' && ['accounting', 'documents'].includes(area))
    );
  }
  open(
    resource: LifecycleResource,
    record: LifecycleRecord,
    label: string,
    action?: LifecycleAction,
  ) {
    if (this.busy() || !this.canManage(resource)) return;
    this.error.set('');
    this.serverReasons.set([]);
    this.selection.set({ resource, record, label, action });
  }
  close() {
    if (!this.busy()) this.selection.set(null);
  }
  async submit(input: LifecycleInput) {
    const selected = this.selection(),
      companyId = this.auth.company()?.id;
    if (
      !selected?.action ||
      !selected.record.lifecycle?.[selected.action]?.allowed ||
      this.busy() ||
      !this.canManage(selected.resource) ||
      this.reasons().length
    )
      return;
    this.busy.set(true);
    this.error.set('');
    this.serverReasons.set([]);
    try {
      await firstValueFrom(
        this.repository.execute(selected.resource, selected.record.id, selected.action, input),
      );
      if (companyId !== this.auth.company()?.id) return;
      this.selection.set(null);
      if (
        selected.action === 'delete' &&
        this.router.url.split('?')[0] === `/${selected.resource}/${selected.record.id}`
      )
        await this.router.navigate(['/', selected.resource]);
      this.actions.saved.next();
      this.actions.notify(
        `${selected.label}: ${lifecycleLabels[selected.action].toLowerCase()} completed.`,
        'Updated',
      );
    } catch (error) {
      if (companyId !== this.auth.company()?.id) return;
      this.error.set((error as Error).message);
      this.serverReasons.set((error as { reasons?: LifecycleReason[] }).reasons ?? []);
      try {
        const record = await firstValueFrom(
          this.repository.get(selected.resource, selected.record.id),
        );
        if (this.selection() && companyId === this.auth.company()?.id)
          this.selection.set({ ...selected, record });
      } catch {
        /* Keep the original error and the dialog usable if refresh also fails. */
      }
    } finally {
      this.busy.set(false);
    }
  }
}
