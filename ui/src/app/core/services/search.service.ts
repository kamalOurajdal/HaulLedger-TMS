import { Injectable, inject } from '@angular/core';
import { ApiClient } from '../../data-access/http/api-client';
@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly api = inject(ApiClient);
  search(search: string) {
    return this.api.get<{ label: string; detail: string; link: string; icon: string }[]>(
      'workspace/search',
      { search },
    );
  }
}
