import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  
  get<T>(path: string, query: Record<string, unknown> = {}): Observable<T> {
    let params = new HttpParams();

    for (const [key, value] of Object.entries(query)){
      if (
        value !== undefined 
        && value !== null 
        && value !== ''
      )
        params = params.set(key, String(value));
    }
      
    return this.http.get<T>(environment.apiBaseUrl + '/' + path, { params });
  }

  post<T>(path: string, body?: unknown): Observable<T> {
    return this.http.post<T>(environment.apiBaseUrl + '/' + path, body);
  }

  patch<T>(path: string, body?: unknown): Observable<T> {
    return this.http.patch<T>(environment.apiBaseUrl + '/' + path, body);
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(environment.apiBaseUrl + '/' + path);
  }
}
