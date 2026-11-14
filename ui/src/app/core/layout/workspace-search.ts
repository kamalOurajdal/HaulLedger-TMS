import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { DynamicDialogRef } from 'primeng/dynamicdialog';
import { distinctUntilChanged, map, of, switchMap, timer } from 'rxjs';
import { requestState } from '../../shared/utils/request-state';
import { SearchService } from '../services/search.service';
import { SkeletonModule } from 'primeng/skeleton';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';

@Component({
  selector: 'app-workspace-search',
  imports: [FormsModule, RouterLink, InputTextModule, IconFieldModule, InputIconModule, SkeletonModule, ButtonModule],
  templateUrl: './workspace-search.html',
})
export class WorkspaceSearch {
  private readonly dialogRef = inject(DynamicDialogRef);
  private readonly searchService = inject(SearchService);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('queryInput');
  readonly query = signal('');
  private readonly searchState = toSignal(
    toObservable(this.query).pipe(
      map(query => query.trim()),
      distinctUntilChanged(),
      switchMap(query =>
        query
          ? requestState(
              timer(350).pipe(
                switchMap(() => this.searchService.search(query)),
              ),
            )
          : of({ value: [], loading: false, error: '' }),
      ),
    ),
    {
      initialValue: { value: [], loading: false, error: '' },
    },
  );

  readonly results = computed(() => this.searchState()?.value ?? []);
  readonly searchLoading = computed(() => this.searchState()?.loading ?? false);
  readonly searchError = computed(() => this.searchState()?.error ?? '');

  constructor() {
    afterNextRender(() => this.input()?.nativeElement.focus());
  }

  close() {
    this.dialogRef.close();
  }
}
