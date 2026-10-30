import { Component, computed, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { combineLatest, map, Subject, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ApiClient, Page } from '../../../data-access/http/api-client';
import { requestState } from '../../utils/request-state';
import { LookupResource } from './resource-filter-registry';
interface LookupRow {
  name?: string;
  firstName?: string;
  lastName?: string;
  unitNumber?: string;
  tripNumber?: string;
  loadNumber?: string;
  settlementNumber?: string;
  invoiceNumber?: string;
}
@Component({
  selector: 'app-resource-entity-select',
  imports: [FormsModule, AutoCompleteModule],
  template: `
    <p-autocomplete
      [inputId]="inputId()"
      [ngModel]="value()"
      (ngModelChange)="valueChange.emit($event ?? null)"
      [suggestions]="choices()"
      (completeMethod)="search.next($event.query)"
      [delay]="350"
      [dropdown]="true"
      [forceSelection]="false"
      [showClear]="true"
      appendTo="body"
      fluid
      [placeholder]="'Search ' + resource()"
      [ariaLabel]="'Search ' + resource()"
    />
    @if (state()?.loading) {
      <small role="status">Loading choices…</small>
    }
    @if (state()?.error) {
      <small role="alert">Could not load choices. Type again to retry.</small>
    }
    @if (state()?.value?.length === 0) {
      <small>No matching choices.</small>
    }
  `,
})
export class ResourceEntitySelect {
  resource = input.required<LookupResource>();
  inputId = input.required<string>();
  value = input<string | null>(null);
  valueChange = output<string | null>();
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthStore);
  readonly search = new Subject<string>();
  readonly state = toSignal(
    combineLatest([this.search, toObservable(this.resource), toObservable(this.auth.company)]).pipe(
      switchMap(([search, resource]) =>
        requestState(
          this.api
            .get<Page<LookupRow>>(resource, { search: search.slice(0, 100), pageSize: 25 })
            .pipe(
              map((page) => [
                ...new Set(
                  page.data.map(
                    (row) =>
                      row.name ??
                      row.unitNumber ??
                      row.tripNumber ??
                      row.loadNumber ??
                      row.settlementNumber ??
                      row.invoiceNumber ??
                      [row.firstName, row.lastName].filter(Boolean).join(' '),
                  ),
                ),
              ]),
            ),
        ),
      ),
    ),
  );
  readonly choices = computed(() => this.state()?.value ?? []);
}
