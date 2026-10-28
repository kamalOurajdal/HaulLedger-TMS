import { Component, input, output } from '@angular/core';
import { PaginatorModule } from 'primeng/paginator';
import { Page } from '../../data-access/http/api-client';
import { ErrorState, LoadingSkeleton, SkeletonLayout } from './presentation-state';
@Component({
  selector: 'app-remote-page-state',
  imports: [PaginatorModule, LoadingSkeleton, ErrorState],
  template: `
    @if (loading()) {
      <app-loading-skeleton [layout]="layout()" [statCount]="statCount()" [showTabs]="showTabs()" />
    }
    @if (error()) {
      <app-error-state [message]="error()" (retry)="retry.emit()" />
    }
    @if (meta(); as page) {
      @if (!error()) {
        <p-paginator
          [first]="(page.page - 1) * page.pageSize"
          [rows]="page.pageSize"
          [totalRecords]="page.total"
          [rowsPerPageOptions]="[10, 20, 30, 50]"
          (onPageChange)="
            pageChange.emit({ page: ($event.page ?? 0) + 1, pageSize: $event.rows ?? 10 })
          "
        />
      }
    }
  `,
})
export class RemotePageState {
  loading = input(false);
  layout = input<SkeletonLayout>('table');
  statCount = input(4);
  showTabs = input(true);
  error = input('');
  meta = input<Page<unknown>['meta']>();
  retry = output<void>();
  pageChange = output<{ page: number; pageSize: number }>();
}
