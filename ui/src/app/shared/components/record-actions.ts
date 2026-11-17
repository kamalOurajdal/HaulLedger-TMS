import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { Popover, PopoverModule } from 'primeng/popover';
import { HasAccessPipe } from '../pipes/has-access.pipe';
import type { TableAction } from './data-table';

@Component({
  selector: 'app-record-actions',
  imports: [ButtonModule, PopoverModule, HasAccessPipe],
  template: `
    <button
      pButton
      iconOnly
      type="button"
      severity="secondary"
      variant="outlined"
      aria-label="Open actions menu"
      [loading]="busy()"
      [disabled]="busy()"
      [attr.aria-busy]="busy()"
      (click)="$event.stopPropagation(); actionMenu.toggle($event)"
    >
      <i class="pi pi-ellipsis-v" aria-hidden="true"></i>
    </button>
    <p-popover
      #actionMenu
      styleClass="[--p-popover-background:var(--surface)] [--p-popover-color:var(--text)] [--p-popover-border-color:var(--border)]"
    >
      <div class="flex flex-col">
        @for (action of actions(); track action) {
          @if ((action.allowedRoles | hasAccess) && (!action.visible || action.visible(record()))) {
            <button
              pButton
              type="button"
              [attr.aria-label]="action.tooltip || 'Record action'"
              [severity]="action.severity || 'secondary'"
              [variant]="action.variant || 'text'"
              [disabled]="action.disabled ? action.disabled(record()) : false"
              class="w-full flex items-center justify-start gap-2.5 text-sm text-left font-medium"
              (click)="$event.stopPropagation(); actionMenu.hide(); action.onClick(record())"
            >
              <i [class]="action.icon" aria-hidden="true"></i>
              <span>{{ action.tooltip }}</span>
            </button>
          }
        }
      </div>
    </p-popover>
  `,
})
export class RecordActions<T> {
  readonly record = input.required<T>();
  readonly actions = input.required<TableAction<T>[]>();
  readonly busy = computed(() => this.actions().some((action) => action.loading?.(this.record())));
  private readonly menu = viewChild(Popover);

  constructor() {
    const document = inject(DOCUMENT);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // Other overlay triggers may stop bubbling, so dismiss during capture.
      const dismissOutside = (event: MouseEvent) => {
        const menu = this.menu();
        const target = event.target as Node | null;
        if (
          menu?.overlayVisible() &&
          !menu.container?.contains(target) &&
          !menu.target?.contains(target)
        ) {
          menu.hide();
        }
      };
      document.addEventListener('click', dismissOutside, true);
      destroyRef.onDestroy(() => document.removeEventListener('click', dismissOutside, true));
    });
  }
}
