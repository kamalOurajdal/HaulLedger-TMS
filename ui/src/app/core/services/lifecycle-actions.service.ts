import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MenuItem } from 'primeng/api';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
import {
  LifecycleAction,
  LifecycleInput,
  LifecycleReason,
  LifecycleRecord,
  LifecycleResource,
  lifecycleLabels,
  lifecycleEligibility,
  resourcePath,
  lifecycleResource,
  lifecycleResources,
} from '../../domain/models/lifecycle';
import { AuthStore } from '../auth/auth-store';
import { AppRessource } from '../config/domain-options';
import {
  ResourceActionDefinition,
  ResourceActionHandlers,
} from '../../domain/models/resource-action';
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
  readonly actionBusy = computed(() => this.busy() || this.actions.mutating());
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
        ? this.error() || this.serverReasons().length
          ? `Cannot ${lifecycleLabels[selected.action].toLowerCase()} ${selected.label}`
          : `${lifecycleLabels[selected.action]} ${selected.label}?`
        : `History and action eligibility · ${selected.label}`
      : '';
  });
  readonly reasons = computed(() => {
    const selected = this.selection();
    if (!selected) return [];
    if (this.serverReasons().length) return this.serverReasons();
    if (selected.action) return [];
    return Object.values(LifecycleAction).flatMap((action) => {
      const value = lifecycleEligibility(selected.record, action);
      return value?.allowed
        ? []
        : (value?.reasons ?? []).map((reason) => ({
            ...reason,
            message: `${lifecycleLabels[action]}: ${reason.message}`,
          }));
    });
  });

  canManage(resource: LifecycleResource) {
    const role = this.auth.user()?.role;
    if (role === 'OWNER' || role === 'ADMIN') return true;
    const area = lifecycleResources[resource]?.area;
    return (
      (role === 'DISPATCHER' && ['dispatch', 'documents'].includes(area ?? '')) ||
      (role === 'ACCOUNTANT' && ['accounting', 'documents'].includes(area ?? ''))
    );
  }
  actionMenuItems<T extends { id: string }, A extends string>(
    record: T,
    definitions: readonly ResourceActionDefinition<T, A>[],
    handlers: ResourceActionHandlers<T, A>,
  ): MenuItem[] {
    if (!record.id) return [];
    const allowed = (definition: ResourceActionDefinition<T, A>) =>
      (!definition.visible || definition.visible(record)) &&
      (!definition.permission || this.canManage(definition.permission)) &&
      (!definition.authorized || definition.authorized(record));
    return definitions.flatMap((definition) => {
      const handler = handlers[definition.id];
      if (!handler || !allowed(definition)) return [];
      const disabled = () => this.actionBusy() || !!definition.disabled?.(record);
      return [
        {
          id: definition.id,
          label: definition.label,
          icon: definition.icon,
          disabled: disabled(),
          styleClass: definition.destructive ? '[&_.p-menu-item-link]:text-(--danger)' : '',
          command: async () => {
            // Menus can outlive the permission/status snapshot that created them.
            if (disabled() || !allowed(definition)) return;
            try {
              await handler(record);
            } catch (error) {
              this.actions.notify(
                error instanceof Error ? error.message : 'Unable to complete action.',
                'Could not save',
                'error',
              );
            }
          },
        },
      ];
    });
  }
  recordLabel(resource: string, record: LifecycleRecord) {
    const row = record as LifecycleRecord & Record<string, unknown>;
    const key = lifecycleResource(resource);
    return String(
      row['loadNumber'] ??
        row['tripNumber'] ??
        row['invoiceNumber'] ??
        row['settlementNumber'] ??
        row['unitNumber'] ??
        row['name'] ??
        row['fileName'] ??
        row['referenceNumber'] ??
        (row['firstName']
          ? `${row['firstName']} ${row['lastName'] ?? ''}`
          : key
            ? (lifecycleResources[key]?.label ?? 'Record')
            : 'Record'),
    );
  }
  menuItems(
    resource: string,
    record: LifecycleRecord,
    excluded: readonly LifecycleAction[] = [],
  ): MenuItem[] {
    const key = lifecycleResource(resource);
    if (!key || !record.id || !this.canManage(key)) return [];
    const label = this.recordLabel(key, record);
    const supported = new Set<LifecycleAction>([
      LifecycleAction.DELETE,
      ...Object.values(LifecycleAction).filter((action) => lifecycleEligibility(record, action)),
    ]);
    const items: MenuItem[] = [...supported]
      .filter((action) => !excluded.includes(action))
      .map((action) => {
        return {
          id: action,
          label: lifecycleLabels[action],
          icon:
            action === LifecycleAction.DELETE
              ? 'pi pi-trash'
              : action === LifecycleAction.ACTIVATE
                ? 'pi pi-refresh'
                : 'pi pi-ban',
          disabled: this.actionBusy(),
          styleClass:
            action === LifecycleAction.DELETE ? '[&_.p-menu-item-link]:text-(--danger)' : '',
          command: () => {
            void this.perform(key, record, label, action);
          },
        };
      });
    if (record.cancelledAt)
      items.push({
        label: 'View lifecycle history',
        icon: 'pi pi-history',
        disabled: this.actionBusy(),
        command: () => this.open(key, record, label),
      });
    return items;
  }
  async perform(
    resource: LifecycleResource,
    record: LifecycleRecord,
    label: string,
    action: LifecycleAction,
  ) {
    if (!record.id || this.actionBusy() || !this.canManage(resource)) return;
    if (resource === AppRessource.MAINTENANCE && action === LifecycleAction.DELETE) {
      const companyId = this.auth.company()?.id;
      this.busy.set(true);
      try {
        record = await firstValueFrom(this.repository.get(resource, record.id));
      } catch (error) {
        this.actions.notify((error as Error).message, 'Could not load maintenance', 'error');
        return;
      } finally {
        this.busy.set(false);
      }
      if (companyId !== this.auth.company()?.id) return;
    }
    if ([LifecycleAction.DELETE, LifecycleAction.CANCEL].includes(action)) {
      this.open(resource, record, label, action);
      return;
    }
    this.selection.set(null);
    await this.execute({ resource, record, label, action }, {});
  }
  open(
    resource: LifecycleResource,
    record: LifecycleRecord,
    label: string,
    action?: LifecycleAction,
  ) {
    if (!record.id || this.actionBusy() || !this.canManage(resource)) return;
    this.error.set('');
    this.serverReasons.set([]);
    this.selection.set({ resource, record, label, action });
  }
  close() {
    if (!this.busy()) this.selection.set(null);
  }
  async submit(input: LifecycleInput) {
    const selected = this.selection();
    if (!selected?.action || this.actionBusy() || !this.canManage(selected.resource)) return;
    await this.execute(selected, input);
  }
  private async execute(selected: Selection, input: LifecycleInput) {
    if (!selected.action) return;
    const companyId = this.auth.company()?.id;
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
        selected.action === LifecycleAction.DELETE &&
        this.router.url.split('?')[0] ===
          `/${resourcePath(selected.resource)}/${selected.record.id}`
      )
        await this.router.navigate(['/', resourcePath(selected.resource)]);
      this.actions.saved.next();
      this.actions.notify(
        `${selected.label}: ${lifecycleLabels[selected.action].toLowerCase()} completed.`,
        'Updated',
      );
    } catch (error) {
      if (companyId !== this.auth.company()?.id) return;
      this.selection.set(selected);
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
