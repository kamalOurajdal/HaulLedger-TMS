import { Component } from '@angular/core';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
@Component({
  selector: 'app-confirm-dialog',
  imports: [ConfirmDialogModule, MessageModule],
  template: `<p-confirmdialog styleClass="w-120 max-w-[95vw]">
    <ng-template #message let-confirmation>
      <div class="flex flex-col gap-4 w-full">
        <p class="m-0 leading-relaxed">{{ confirmation.message }}</p>
        @if (confirmation.effects?.length) {
          <section
            aria-labelledby="confirmation-effects-heading"
            class="rounded-lg border border-(--border) bg-(--surface-alt) p-4"
          >
            <h3
              id="confirmation-effects-heading"
              class="m-0 text-sm font-semibold text-(--heading)"
            >
              What will happen
            </h3>
            <ul class="mt-3 mb-0 list-disc space-y-2 pl-5 leading-relaxed">
              @for (effect of confirmation.effects; track $index) {
                <li>{{ effect }}</li>
              }
            </ul>
          </section>
        }
        @if (confirmation.warning) {
          <p-message severity="error" variant="simple" icon="pi pi-exclamation-triangle">{{
            confirmation.warning
          }}</p-message>
        }
      </div>
    </ng-template>
  </p-confirmdialog>`,
})
export class ConfirmDialog {}
