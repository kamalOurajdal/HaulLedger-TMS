import { CommonModule } from '@angular/common';
import { Component, effect, inject, input, output } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { FormWorkflow } from './form-workflow';

export interface FormReviewSection {
  label: string;
  step: number;
  rows: { label: string; value: string }[];
}

@Component({
  selector: 'app-form-shell',
  imports: [CommonModule, TabsModule, ButtonModule],
  template: `
    @if (initializing()) {
      <span role="status" class="sr-only">Loading record…</span>
      <div class="workflow-body min-w-0 p-5 max-[700.01px]:px-0">
        <div class="form-grid grid grid-cols-2 gap-4.5 max-[480.01px]:grid-cols-[1fr]">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="field flex flex-col gap-1.75 min-w-0 max-[480.01px]:gap-2">
              <div class="h-4 bg-(--border) rounded w-1/3 animate-pulse"></div>
              <div class="h-9 bg-(--border) rounded w-full animate-pulse mt-1"></div>
            </div>
          }
          <div
            class="field flex flex-col gap-1.75 min-w-0 col-span-full max-[480.01px]:col-auto max-[480.01px]:gap-2"
          >
            <div class="h-4 bg-(--border) rounded w-1/4 animate-pulse"></div>
            <div class="h-24 bg-(--border) rounded w-full animate-pulse mt-1"></div>
          </div>
        </div>
      </div>
      <!-- SKELETON FOOTER -->
      <div
        class="sticky bottom-0 z-10 flex flex-wrap justify-end gap-3 border-t border-(--border) bg-(--surface) px-5 py-4 max-[480.01px]:px-0"
      >
        <div class="h-10 w-24 bg-(--border) rounded animate-pulse"></div>
        <div class="h-10 w-28 bg-(--border) rounded animate-pulse"></div>
      </div>
    } @else if (initializationError()) {
      <!-- ERROR STATE -->
      <div
        class="m-5 p-6 [border-width:1px] border-solid border-red-200 bg-red-50 dark:bg-red-950/20 dark:border-red-900 rounded-xl flex flex-col items-center justify-center text-center gap-4"
      >
        <i class="pi pi-exclamation-circle text-red-500 text-4xl" aria-hidden="true"></i>
        <div>
          <h3 class="text-red-800 dark:text-red-400 font-[550] m-0 mb-1.5 text-lg">
            Failed to load record
          </h3>
          <p role="alert" class="text-red-600 dark:text-red-300 text-sm m-0">
            {{ initializationError() }}
          </p>
        </div>
        <div class="flex flex-wrap justify-center gap-3 mt-2">
          <button
            pButton
            type="button"
            severity="danger"
            icon="pi pi-refresh"
            label="Try Again"
            (click)="retry.emit()"
          >
            Retry
          </button>
          <button
            pButton
            type="button"
            variant="outlined"
            severity="secondary"
            label="Cancel"
            (click)="cancel.emit()"
          >
            Cancel
          </button>
        </div>
      </div>
    } @else {
      <!-- LOADED FORM STATE (Your Original Code) -->
      <p-tabs [value]="wizard().step()" (valueChange)="wizard().go(+$event!)">
        <p-tablist>
          @for (section of wizard().sections; track section.label; let i = $index) {
            <p-tab [value]="i" class="flex items-center justify-start gap-2">
              <span>{{ i + 1 }}. {{ section.label }}</span>
              @if (i < wizard().step() && wizard().validStep(i)) {
                <i class="pi pi-check text-green-700" aria-label="Complete"></i>
              }
            </p-tab>
          }
          <p-tab [value]="wizard().sections.length"
            >{{ wizard().sections.length + 1 }}. Review</p-tab
          >
        </p-tablist>
      </p-tabs>

      <div class="workflow-body min-w-0 p-5 max-[700.01px]:px-0">
        <div [hidden]="wizard().step() !== wizard().sections.length">
          <div class="review-grid grid grid-cols-2 gap-4 max-[700.01px]:grid-cols-[1fr]">
            @for (section of review(); track section.step) {
              @if (section.rows.length) {
                <section
                  class="p-4.5 mt-3 mr-0 mb-3 ml-0 [border-width:1px] border-solid border-(--border) rounded-xl bg-(--surface) min-w-0 [&_h3]:mt-0 [&_h3]:mr-0 [&_h3]:mb-2.5 [&_h3]:ml-0 [&_dl]:m-0 [&_dl_>_div]:flex [&_dl_>_div]:justify-between [&_dl_>_div]:gap-4 [&_dl_>_div]:pt-2 [&_dl_>_div]:pr-0 [&_dl_>_div]:pb-2 [&_dl_>_div]:pl-0 [&_dl_>_div]:[border-bottom-width:1px] [&_dl_>_div]:[border-bottom-style:solid] [&_dl_>_div]:border-b-(--border) [&_dt]:text-(--muted) [&_dd]:m-0 [&_dd]:text-right [&_dd]:wrap-anywhere max-[700.01px]:[&_dl_>_div]:flex-wrap"
                >
                  <!-- ... rest of your review loop ... -->
                  <div
                    class="flush flex items-center justify-between gap-3.75 pt-5 pr-5.25 pb-4.5 pl-5.25 [&_p]:text-sm [&_p]:text-(--muted) [&_p]:mt-1.25 [&.flush]:pt-0 [&.flush]:pr-0 [&.flush]:pb-5 [&.flush]:pl-0"
                  >
                    <h3>{{ section.label }}</h3>
                    <button
                      pButton
                      type="button"
                      variant="text"
                      (click)="wizard().go(section.step)"
                      [attr.aria-label]="'Edit ' + section.label"
                    >
                      Edit
                    </button>
                  </div>
                  <dl>
                    @for (row of section.rows; track row.label) {
                      @if (row.value) {
                        <div>
                          <dt>{{ row.label }}</dt>
                          <dd>{{ row.value }}</dd>
                        </div>
                      }
                    }
                  </dl>
                </section>
              }
            }
            <ng-content select="[review]" />
          </div>
        </div>
        <div [hidden]="wizard().step() === wizard().sections.length">
          <ng-content />
        </div>
      </div>

      @if (wizard().error) {
        <p class="error-text px-5 py-3" role="alert">{{ wizard().error }}</p>
      }

      <div
        class="sticky bottom-0 z-10 flex flex-wrap justify-end gap-3 border-t border-(--border) bg-(--surface) px-5 py-4 max-[480.01px]:px-0"
      >
        <button
          pButton
          type="button"
          severity="secondary"
          variant="outlined"
          (click)="cancel.emit()"
          [disabled]="wizard().saving"
        >
          Cancel
        </button>

        @if (wizard().step() > 0) {
          <button
            pButton
            type="button"
            severity="secondary"
            (click)="wizard().go(wizard().step() - 1)"
            [disabled]="wizard().saving"
          >
            <i class="pi pi-arrow-left"></i> Back
          </button>
        }

        @if (wizard().step() < wizard().sections.length) {
          <button pButton type="button" (click)="wizard().go(wizard().step() + 1)">
            {{ wizard().step() === wizard().sections.length - 1 ? 'Review details' : 'Continue' }}
            <i class="pi pi-arrow-right" aria-hidden="true"></i>
          </button>
        } @else {
          <button pButton type="button" (click)="save.emit()" [disabled]="wizard().saving">
            @if (wizard().saving) {
              <i class="pi pi-spinner pi-spin"></i>
            }
            {{ saveLabel() }}
          </button>
        }
      </div>
    }
  `,
})
export class FormShell {
  private readonly messages = inject(MessageService);
  constructor() {
    effect(() => {
      const error = this.initializationError();
      if (error)
        this.messages.add({
          severity: 'error',
          summary: 'Could not load form',
          detail: error,
          life: 4000,
        });
    });
  }

  wizard = input.required<FormWorkflow>();
  saveLabel = input('Save');
  reviewSections = input<FormReviewSection[] | null>(null);

  // NEW INPUTS & OUTPUTS
  initializing = input<boolean>(false);
  initializationError = input<string | null>(null);
  retry = output<void>();

  // EXISTING OUTPUTS
  save = output<void>();
  cancel = output<void>();

  review(): FormReviewSection[] {
    return (
      this.reviewSections() ??
      this.wizard().sections.map((section, step) => ({
        label: section.label,
        step,
        rows: section.fields.map((field) => ({
          label: field.label,
          value: this.wizard().display(field.key),
        })),
      }))
    );
  }
}
