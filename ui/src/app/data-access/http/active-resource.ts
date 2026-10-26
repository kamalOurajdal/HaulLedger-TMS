import { Injectable, signal } from '@angular/core';
import type { ResourceStore } from './resource-store';

/** Coordinates the shell's pager and refresh after a command from another feature. */
@Injectable({ providedIn: 'root' })
export class ActiveResource {
  readonly current = signal<ResourceStore | null>(null);
  async refreshOther(source: ResourceStore) {
    const current = this.current();
    if (current && current !== source) await current.refresh();
  }
}
