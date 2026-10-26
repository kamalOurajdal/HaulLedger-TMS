import { Injectable } from '@angular/core';
import { ResourceStore } from './resource-store';
export type { WorkspacePage } from './resource-store';

/** Compatibility store for shell state and non-record routes. */
@Injectable({ providedIn: 'root' })
export class WorkspaceRepository extends ResourceStore {
  constructor() {
    super();
  }
}
