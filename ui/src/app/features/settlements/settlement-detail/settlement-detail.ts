import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { DetailLoading } from '../../detail-loading';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { combineLatest, firstValueFrom, switchMap, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { recordLabel } from '../../../shared/utils/view-rows';
import { DriverSettlement, SettlementLineItem } from '../settlements.models';
import { SettlementsService } from '../settlements.service';

@Component({
  selector: 'app-settlement-detail',
  imports: [
    MenuModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    ...SHARED,
    RelationshipStrip,
  ],
  templateUrl: './settlement-detail.html',
})
export class SettlementDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('settlements', record);
  }
  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  number = Number;
  data = inject(SettlementsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly routeParams = toSignal(inject(ActivatedRoute).paramMap);
  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');
  readonly detailState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(switchMap(([id]) => requestState(this.data.get(id)))),
  );
  readonly readDetail = computed(() => this.detailState()?.value);
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly loading = computed(() => this.detailState()?.loading ?? true);
  readonly error = computed(() => this.detailState()?.error ?? '');
  readonly readSettlementLines = computed<SettlementLineItem[]>(() =>
    this.readSettlements().flatMap((row) => row.settlementLineItem_settlement ?? []),
  );
  readonly readSettlements = computed<DriverSettlement[]>(() =>
    this.readDetail() ? [this.readDetail()!] : [],
  );

  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  id = computed(() => this.params()?.get('id') || '');
  settlement = this.readDetail;
  lines = computed(() => this.readSettlementLines().filter((l) => l.settlementId === this.id()));
  advances = computed(() =>
    this.lines()
      .filter((l) => l.type === 'ADVANCE')
      .reduce((sum, line) => sum + Number(line.amount), 0),
  );
  async approve() {
    await this.a.run(async () => {
      await firstValueFrom(
        this.data.approveSettlement(this.id()).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Settlement approved.');
    });
  }
  pay() {
    this.a.confirm('Mark this settlement paid?', async () => {
      await firstValueFrom(
        this.data.paySettlement(this.id()).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Settlement and source adjustments marked settled. No funds were transferred.');
    });
  }
}
