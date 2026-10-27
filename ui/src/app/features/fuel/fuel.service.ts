import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateFuelInput, FuelTransaction, UpdateFuelInput } from './fuel.models';

@Injectable({ providedIn: 'root' })
export class FuelService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<FuelTransaction>> {
    return this.api.get<Page<FuelTransaction>>('workspace/fuel', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/fuel/stats', filters);
  }
  get(id: string): Observable<FuelTransaction & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: FuelTransaction; financials: Record<string, ApiRecord> }>('workspace/fuel/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  create(input: CreateFuelInput) {
    return this.api.post<FuelTransaction>('fuel', input);
  }
  update(id: string, input: UpdateFuelInput) {
    return this.api.patch<FuelTransaction>('fuel/' + id, input);
  }
  addFuel(input: CreateFuelInput) {
    return this.create(input);
  }
}
