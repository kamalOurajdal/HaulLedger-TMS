import { NgTemplateOutlet } from '@angular/common';
import { Component, contentChild, input, output, TemplateRef } from '@angular/core';
import { PaginatorModule } from 'primeng/paginator';
import { Page } from '../../data-access/http/api-client';
import { ErrorState, LoadingSkeleton } from './presentation-state';
@Component({
  selector: 'app-related-panel',
  imports: [NgTemplateOutlet, PaginatorModule, LoadingSkeleton, ErrorState],
  template: `
    @if (loading() && !keepContentWhileLoading()) {
      <app-loading-skeleton layout="table" />
    } @else if (error()) {
      <app-error-state [message]="error()" (retry)="pageChange.emit(1)" />
    } @else {
      <ng-container [ngTemplateOutlet]="content() ?? null" />
      @if (meta(); as page) {
        @if (!loading() && page.total > page.pageSize) {
          <p-paginator
            [first]="(page.page - 1) * page.pageSize"
            [rows]="page.pageSize"
            [totalRecords]="page.total"
            (onPageChange)="pageChange.emit(($event.page ?? 0) + 1)"
          />
        }
      }
    }
  `,
})
export class RelatedPanel {
  loading = input(false);
  keepContentWhileLoading = input(false);
  error = input('');
  meta = input<Page<unknown>['meta']>();
  pageChange = output<number>();
  content = contentChild(TemplateRef);
}
