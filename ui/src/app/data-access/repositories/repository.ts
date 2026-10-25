import { Signal, computed, signal } from '@angular/core';
/** Replace the mock provider with an HTTP-backed cache; pages depend only on this contract.
 * Reads are reactive snapshots. Commands return Promises to match future network writes. */
export abstract class Repository<T extends { id: string }> {
  abstract readonly items: Signal<T[]>;
  abstract getById(id: string): T | undefined;
  abstract create(entity: T): Promise<T>;
  abstract update(id: string, patch: Partial<T>): Promise<T>;
  abstract remove(id: string): Promise<boolean>;
  /** Unit-of-work write used by application workflows after validation. */
  abstract replaceAll(rows: T[]): void;
  getAll(): Signal<T[]> {
    return this.items;
  }
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}
export class MockRepository<T extends { id: string }> extends Repository<T> {
  private readonly state = signal<T[]>([]);
  readonly items = computed(() => this.state());
  constructor(seed: T[]) {
    super();
    this.replaceAll(seed);
  }
  getById(id: string): T | undefined {
    return this.items().find((row) => row.id === id);
  }
  async create(entity: T): Promise<T> {
    if (this.getById(entity.id)) throw Error('This record already exists.');
    this.replaceAll([...this.items(), entity]);
    return this.getById(entity.id)!;
  }
  async update(id: string, patch: Partial<T>): Promise<T> {
    if (!this.getById(id)) throw Error('Record not found.');
    this.replaceAll(this.items().map((row) => (row.id === id ? { ...row, ...patch, id } : row)));
    return this.getById(id)!;
  }
  async remove(id: string): Promise<boolean> {
    if (!this.getById(id)) return false;
    this.replaceAll(this.items().filter((row) => row.id !== id));
    return true;
  }
  replaceAll(rows: T[]): void {
    if (new Set(rows.map((row) => row.id)).size !== rows.length)
      throw Error('Duplicate record identifier.');
    this.state.set(freeze(structuredClone(rows)));
  }
}
