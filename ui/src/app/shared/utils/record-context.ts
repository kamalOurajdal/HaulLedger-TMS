import { Injectable, InjectionToken, inject } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { ActiveResource } from '../../data-access/http/active-resource';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { RecordRelations } from './record-relations';
export const RECORD_CONTEXT = new InjectionToken<RecordRelations>('feature record context');
@Injectable({ providedIn: 'root' })
export class PageContext {
  private active = inject(ActiveResource);
  private fallback = inject(WorkspaceRepository);
  private auth = inject(AuthStore);
  private views = new WeakMap<object, RecordRelations>();
  get repository() {
    return this.active.current() ?? this.fallback;
  }
  get records() {
    const repository = this.repository;
    let view = this.views.get(repository);
    if (!view) {
      view = new RecordRelations(repository, this.auth);
      this.views.set(repository, view);
    }
    return view;
  }
}
/** Shared widgets inherit their feature's response context, including dialog forms. */
export function injectRecordContext() {
  const local = inject(RECORD_CONTEXT, { optional: true });
  if (local) return () => local;
  const page = inject(PageContext);
  return () => page.records;
}
