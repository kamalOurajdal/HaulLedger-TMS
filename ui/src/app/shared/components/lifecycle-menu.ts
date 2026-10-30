import { Component, computed, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { MenuItem } from 'primeng/api';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import {
  LifecycleAction,
  LifecycleRecord,
  lifecycleLabels,
  lifecycleResource,
  lifecycleResources,
} from '../../domain/models/lifecycle';

@Component({
  selector: 'app-lifecycle-menu',
  imports: [ButtonModule, MenuModule],
  template: `@if (items().length) {
    <p-menu #menu [model]="items()" [popup]="true" appendTo="body" />
    <button
      pButton
      type="button"
      icon="pi pi-ellipsis-v"
      variant="text"
      severity="secondary"
      size="small"
      [attr.aria-label]="'Actions for ' + label()"
      [disabled]="actions.busy()"
      (click)="$event.stopPropagation(); menu.toggle($event)"
    >
        <i class="pi pi-ellipsis-v"></i>  
  </button>
  }`,
})
export class LifecycleMenu {
  readonly resource = input.required<string>();
  readonly record = input.required<LifecycleRecord>();
  readonly actions = inject(LifecycleActionsService);
  readonly label = computed(() => {
    const row = this.record() as LifecycleRecord & Record<string, unknown>;
    const resource = lifecycleResource(this.resource());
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
          : resource
            ? lifecycleResources[resource].label
            : 'Record'),
    );
  });
  readonly items = computed<MenuItem[]>(() => {
    const resource = lifecycleResource(this.resource()),
      row = this.record();
    if (!resource || !row.lifecycle || !this.actions.canManage(resource)) return [];
    const items = Object.entries(row.lifecycle)
      .filter(([, eligibility]) => eligibility?.allowed)
      .map(([action]) => ({
        label: `${lifecycleLabels[action as LifecycleAction]}${action === 'remove-adjustment' ? '' : ' ' + lifecycleResources[resource].label}`,
        icon:
          action === 'delete'
            ? 'pi pi-trash'
            : action === 'activate'
              ? 'pi pi-refresh'
              : 'pi pi-ban',
        command: () => this.actions.open(resource, row, this.label(), action as LifecycleAction),
      }));
    if (row.voidedAt || row.reversedAt || row.cancelledAt)
      items.push({
        label: 'View lifecycle history',
        icon: 'pi pi-history',
        command: () => this.actions.open(resource, row, this.label()),
      });
    if (Object.values(row.lifecycle).some((value) => !value?.allowed))
      items.push({
        label: 'Why actions are unavailable',
        icon: 'pi pi-info-circle',
        command: () => this.actions.open(resource, row, this.label()),
      });
    return items;
  });
}
