import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type {
  CreateSettlementInput,
  DriverSettlement,
  SettlementPreview,
  SettlementPreviewQuery,
  UpdateSettlementInput,
} from './settlements.models';

@Injectable({ providedIn: 'root' })
export class SettlementsService extends FeatureService<DriverSettlement> {
  constructor() {
    super('settlements');
  }
  create(input: CreateSettlementInput) {
    return this.command<DriverSettlement>('POST', 'settlements', input);
  }
  update(id: string, input: UpdateSettlementInput) {
    return this.command<DriverSettlement>('PATCH', 'settlements/' + id, input);
  }
  preview(query: SettlementPreviewQuery) {
    return this.read<SettlementPreview>('settlements/preview', { ...query });
  }
  approveSettlement(id: string) {
    return this.command('POST', 'settlements/' + id + '/approve', {});
  }
  paySettlement(id: string) {
    return this.command('POST', 'settlements/' + id + '/pay', {
      paidDate: new Date().toISOString(),
    });
  }
}
