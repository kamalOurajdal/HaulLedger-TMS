import { Injectable } from '@angular/core';
import { ApiRecord } from '../../data-access/http/api-types';
import { FeatureService } from '../../data-access/http/feature-service';

import type { InboxItem } from './inbox.models';

@Injectable({ providedIn: 'root' })
export class InboxService extends FeatureService<InboxItem> {
  constructor() {
    super('inbox');
  }
  confirmExtraction(id: string, field: string) {
    const item = this.repository.all<ApiRecord>('inbox').find((i) => i['id'] === id);
    const value = item?.['extractionResult_inboxItem']?.find(
      (f: ApiRecord) => f['field'] === field,
    );
    if (!value) throw Error('Extraction field was not found.');
    return this.command('PATCH', `inbox/${id}/extractions/${value.id}`, {
      value: String(value['extractedValue']),
      confirmed: true,
    });
  }
  setInboxStatus(id: string, status: InboxItem['status']) {
    return this.command('PATCH', 'inbox/' + id, { status });
  }
  removeInbox(id: string) {
    return this.setInboxStatus(id, 'IGNORED');
  }
}
