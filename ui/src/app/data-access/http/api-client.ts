import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private http = inject(HttpClient);

  get<T>(path: string, query: Record<string, unknown> = {}) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query))
      if (value !== undefined && value !== null && value !== '')
        params = params.set(key, String(value));
    return this.http.get<T>(environment.apiBaseUrl + '/' + path, { params });
  }

  read<T>(path: string, query: Record<string, unknown> = {}) {
    return firstValueFrom(this.get<T>(path, query));
  }

  command<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
    return firstValueFrom(
      this.http.request<T>(method, environment.apiBaseUrl + '/' + path, { body }),
    );
  }
}
