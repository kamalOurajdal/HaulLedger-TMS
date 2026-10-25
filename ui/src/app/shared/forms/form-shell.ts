import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TabsModule } from 'primeng/tabs';
import { ButtonModule } from 'primeng/button';
import { FormWorkflow } from './form-workflow';

export interface FormReviewSection {
  label: string;
  step: number;
  rows: { label: string; value: string }[];
}

@Component({
  selector: 'app-form-shell',
  imports: [CommonModule, TabsModule, ButtonModule],
  template: ` <p-tabs [value]="wizard().step()" (valueChange)="wizard().go(+$event!)">
      <p-tablist>
        @for (section of wizard().sections; track section.label; let i = $index) {
          <p-tab [value]="i" class="flex items-center justify-start gap-2">
            <span>{{ i + 1 }}. {{ section.label }}</span>
            @if (i < wizard().step() && wizard().validStep(i)) {
              <i class="pi pi-check text-green-700" aria-label="Complete"></i>
            }
          </p-tab>
        }
        <p-tab [value]="wizard().sections.length">{{ wizard().sections.length + 1 }}. Review</p-tab>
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
                <div
                  class="flush flex items-center justify-between gap-3.75 pt-5 pr-5.25 pb-4.5 pl-5.25 [&_p]:text-sm [&_p]:text-(--muted) [&_p]:mt-1.25 [&.flush]:pt-0 [&.flush]:pr-0 [&.flush]:pb-5 [&.flush]:pl-0 in-[.attention-panel]:pt-4.25 in-[.attention-panel]:pr-4.25 in-[.attention-panel]:pb-2.25 in-[.attention-panel]:pl-4.25 in-[.attention-panel]:flex-wrap in-[.attention-panel]:gap-1 [.attention-panel_&_>_.small]:text-xs [.attention-panel_&_>_.small]:hidden in-[.fleet-panel]:pt-4.25 in-[.fleet-panel]:pr-4.25 in-[.fleet-panel]:pb-2.5 in-[.fleet-panel]:pl-4.25 [.fleet-panel_&_p]:text-xs in-[.recent-loads]:pb-4.25 min-[1600px]:[&_h2]:text-lg max-[760.01px]:in-[.attention-panel]:pt-4.75 max-[760.01px]:in-[.attention-panel]:pr-5 max-[760.01px]:in-[.attention-panel]:pb-2.5 max-[760.01px]:in-[.attention-panel]:pl-5 max-[760.01px]:[&_p]:text-sm max-[480.01px]:pt-4.75 max-[480.01px]:pr-4.25 max-[480.01px]:pb-4.75 max-[480.01px]:pl-4.25 max-[480.01px]:[&_h2]:text-lg max-[480.01px]:[&_.text-link]:text-xs max-[700.01px]:flex-wrap max-[700.01px]:gap-3"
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
      class="dialog-footer sticky-footer sticky bottom-0 z-10 flex flex-wrap justify-end gap-3 border-t border-(--border) bg-(--surface) px-5 py-4 max-[480.01px]:px-0"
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
          <i class="pi pi-arrow-left"></i>
          Back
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
    </div>`,
})
export class FormShell {
  wizard = input.required<FormWorkflow>();
  saveLabel = input('Save');
  reviewSections = input<FormReviewSection[] | null>(null);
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
  save = output<void>();
  cancel = output<void>();
}
