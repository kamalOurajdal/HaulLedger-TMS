import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { ResourceStore } from '../../data-access/http/resource-store';
import { RecordRelations } from '../../shared/utils/record-relations';
import type { PerDiemEntry } from './per-diems.models';
import { ManualPerDiem, PerDiemPolicy } from './per-diems.models';
import { PerDiemPage, PerDiemRepository } from './per-diems.repository';
@Injectable({ providedIn: 'root' })
export class PerDiemsService extends RecordRelations {
  constructor() {
    super(new ResourceStore('per-diems'), inject(AuthStore));
    let company = this.auth.company()?.id;
    effect(() => {
      const current = this.auth.company()?.id;
      if (current !== company) {
        company = current;
        this.version++;
        this.page.set(null);
        this.detail.set(null);
        this.error.set('');
        this.loading.set(false);
      }
    });
  }
  private repo = inject(PerDiemRepository);

  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );
  readonly list = computed(() => this.page()?.data ?? []);
  readonly detail = signal<PerDiemEntry | null>(null);
  async get(id: string) {
    const version = this.version,
      detailVersion = ++this.detailVersion;
    const row = await this.repo.get(id);
    if (version === this.version && detailVersion === this.detailVersion) this.detail.set(row);
    return row;
  }
  readonly page = signal<PerDiemPage | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  private version = 0;
  private detailVersion = 0;
  private query: Record<string, unknown> = {};
  async load(query: Record<string, unknown> = this.query) {
    this.query = query;
    const version = ++this.version;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.repo.list(query);
      if (version === this.version) this.page.set(result);
    } catch (e) {
      if (version === this.version) this.error.set((e as Error).message);
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }
  async mutate(work: () => Promise<unknown>) {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    try {
      await work();
      await this.load();
      return true;
    } catch (e) {
      this.error.set((e as Error).message);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  loadList(query: Record<string, unknown> = {}) {
    return this.load(query);
  }
  update(id: string, value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>) {
    return this.edit(id, value);
  }
  policy() {
    return this.repo.policy();
  }
  savePolicy(value: PerDiemPolicy) {
    return this.repo.savePolicy(value);
  }
  effective(id: string) {
    return this.repo.effective(id);
  }
  trip(id: string) {
    return this.repo.trip(id);
  }
  generate(id: string, regenerate = false, includeRejected = false) {
    return this.repo.generate(id, regenerate, includeRejected);
  }
  actualDates(id: string, start: string, end: string) {
    return this.repo.actualDates(id, start, end);
  }
  create(value: ManualPerDiem) {
    return this.repo.create(value);
  }
  edit(id: string, value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>) {
    return this.repo.edit(id, value);
  }
  review(action: 'approve' | 'reject', ids: string[], reason?: string) {
    return this.repo.review(action, ids, reason);
  }
  revise(id: string) {
    return this.repo.revise(id);
  }
}
