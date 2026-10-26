import { Component, computed, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule } from 'primeng/paginator';
import { injectRecordContext } from '../utils/record-context';
@Component({
  selector: 'app-remote-page-state',
  imports: [PaginatorModule, ButtonModule],
  template: `
    @if (part() !== 'pager') {
      @if (repository.loading()) {
        <div
          class="soft-callout flex gap-3.5 items-start bg-(--accent-soft) [border-width:1px] border-solid border-[#dce9df] rounded-lg p-4.75 [&_>_.pi]:mt-0.75 [&_>_.pi]:text-(--accent) [&_>_.pi]:text-[17px] [&_h3]:text-base [&_h3]:mb-1.5 [&_p]:text-sm [&_p]:text-(--muted) [&_p]:leading-[1.7] [&_.p-button]:mt-1.25 [&_.text-link]:mt-2 [&_>_div]:flex-1 [&_>_a]:self-center [&_>_a]:whitespace-nowrap in-[.app-dark]:border-[#3b513d] max-[760.01px]:flex-wrap max-[760.01px]:[&_>_.text-link]:ml-7.5"
          role="status"
        >
          <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>Loading your records…
        </div>
      }
      @if (repository.error()) {
        <div
          class="soft-callout flex gap-3.5 items-start bg-(--accent-soft) [border-width:1px] border-solid border-[#dce9df] rounded-lg p-4.75 [&_>_.pi]:mt-0.75 [&_>_.pi]:text-(--accent) [&_>_.pi]:text-[17px] [&_h3]:text-base [&_h3]:mb-1.5 [&_p]:text-sm [&_p]:text-(--muted) [&_p]:leading-[1.7] [&_.p-button]:mt-1.25 [&_.text-link]:mt-2 [&_>_div]:flex-1 [&_>_a]:self-center [&_>_a]:whitespace-nowrap in-[.app-dark]:border-[#3b513d] max-[760.01px]:flex-wrap max-[760.01px]:[&_>_.text-link]:ml-7.5"
          role="alert"
        >
          <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
          <div>
            <strong>{{
              repository.notFound() ? 'Record not found' : 'Unable to load records'
            }}</strong>
            <p>{{ repository.error() }}</p>
          </div>
          <button
            pButton
            severity="secondary"
            (click)="repository.refresh()"
            [disabled]="repository.loading()"
          >
            Retry
          </button>
        </div>
      }
    }
    @if (part() !== 'status') {
      @if (isList() && repository.resource() !== 'loads' && !repository.error()) {
        <p-paginator
          class="bg-(--surface) border border-(--border) rounded-lg mt-5"
          [first]="(repository.meta().page - 1) * repository.meta().pageSize"
          [rows]="repository.meta().pageSize"
          [totalRecords]="repository.meta().total"
          [rowsPerPageOptions]="[10, 20, 30, 50]"
          [showCurrentPageReport]="true"
          currentPageReportTemplate="{first}–{last} of {totalRecords} records"
          (onPageChange)="
            repository.loadPage({
              ...repository.query(),
              page: ($event.page ?? 0) + 1,
              pageSize: $event.rows ?? 10,
            })
          "
        />
      }
      @if (repository.detailId() && related().length) {
        <details
          class="panel-pad bg-(--surface) [border-width:1px] border-solid border-(--border) rounded-[9px] [box-shadow:var(--shadow)] min-w-0 overflow-hidden p-5.5 [&_>_p.muted]:text-sm [&_>_p.muted]:mt-1.75"
        >
          <summary>Browse related records</summary>
          <p class="note text-(--muted) text-xs leading-[1.8] mt-4.25 [&_.pi]:text-xs [&_.pi]:mr-1">
            Related tabs show the selected page. Financial totals cover all saved records.
          </p>
          @for (item of related(); track item.name) {
            <div class="mt-3 flex flex-wrap items-center justify-end gap-3">
              <span>{{ item.name }} · {{ item.meta.total }} records</span
              ><p-paginator
                [first]="(item.meta.page - 1) * item.meta.pageSize"
                [rows]="item.meta.pageSize"
                [totalRecords]="item.meta.total"
                (onPageChange)="repository.relatedPage(item.name, ($event.page ?? 0) + 1)"
              />
            </div>
          }
        </details>
      }
    }
  `,
})
export class RemotePageState {
  part = input<'status' | 'pager' | 'all'>('all');
  private recordContext = injectRecordContext();
  get repository() {
    return this.recordContext().repository;
  }
  related = computed(() =>
    Object.entries(this.repository.relatedPages())
      .filter(([, page]) => page.meta.total > 10)
      .map(([name, page]) => ({ name, meta: page.meta })),
  );
  isList = computed(
    () =>
      !this.repository.detailId() &&
      ![
        '',
        'dashboard',
        'profitability',
        'reports',
        'settings',
        'onboarding',
        'integrations',
        'analyze',
      ].includes(this.repository.resource()),
  );
}
