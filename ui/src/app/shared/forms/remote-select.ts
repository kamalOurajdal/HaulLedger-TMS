import { Directive, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Select } from 'primeng/select';
import { catchError, debounceTime, EMPTY, Observable, Subject, switchMap } from 'rxjs';
import { Page } from '../../data-access/http/api-client';
@Directive({ selector: 'p-select[remoteOptions]' })
export class RemoteSelect {
  remoteOptions = input.required<(search: string) => Observable<Page<any>>>();
  optionsLoaded = output<any[]>();
  private readonly select = inject(Select);
  private readonly search = new Subject<string>();
  constructor() {
    this.select.onShow.subscribe(() => this.search.next(''));
    this.select.onFilter.subscribe((event) => this.search.next(event.filter));
    this.search
      .pipe(
        debounceTime(350),
        switchMap((query) => this.remoteOptions()(query).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((page) => this.optionsLoaded.emit(page.data));
  }
}
