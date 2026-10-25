import { Directive, input, inject, DestroyRef } from '@angular/core';
import { Select } from 'primeng/select';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { ActionsService } from '../../core/services/actions.service';
@Directive({ selector: 'p-select[remoteOptions]' })
export class RemoteSelect {
  remoteOptions = input.required<string>();
  private select = inject(Select);
  private repository = inject(WorkspaceRepository);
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
