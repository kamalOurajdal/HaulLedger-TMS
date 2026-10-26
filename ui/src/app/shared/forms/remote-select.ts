import { DestroyRef, Directive, inject, input } from '@angular/core';
import { Select } from 'primeng/select';
import { ActionsService } from '../../core/services/actions.service';
import { injectRecordContext } from '../utils/record-context';
@Directive({ selector: 'p-select[remoteOptions]' })
export class RemoteSelect {
  remoteOptions = input.required<string>();
  private select = inject(Select);
  private recordContext = injectRecordContext();
  get repository() {
    return this.recordContext().repository;
  }
  private actions = inject(ActionsService);
  private destroy = inject(DestroyRef);
  private timer?: ReturnType<typeof setTimeout>;
  constructor() {
    const show = this.select.onShow.subscribe(() => this.search(''));
    const filter = this.select.onFilter.subscribe((event) => this.search(event.filter));
    this.destroy.onDestroy(() => {
      show.unsubscribe();
      filter.unsubscribe();
      clearTimeout(this.timer);
    });
  }
  private search(query: string) {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () =>
        void this.repository
          .options(this.remoteOptions(), query)
          .catch((error) => this.actions.notify(error.message, 'Could not load options', 'error')),
      300,
    );
  }
}
