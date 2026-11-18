import { ErrorCode } from '../../common/domain/error-code.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { decimal, percentOf, positive } from '../../common/domain/money.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { Role } from '../auth/auth.enums.js';
import type { EffectivePerDiemPolicy } from './per-diem-calculator.js';
import type {
  CompanyPerDiemPolicyDto,
  DriverPerDiemConfigDto,
} from './per-diem.dto.js';
import { PerDiemPolicyMode, PerDiemPolicySource } from './per-diems.enums.js';

export function requirePerDiemManager(a: Actor) {
  invariant(
    isOneOf(a.role, [Role.OWNER, Role.ADMIN, Role.ACCOUNTANT]),
    ErrorCode.FORBIDDEN,
    'Your role cannot manage per diem.',
    403,
  );
}
@Injectable()
export class PerDiemPolicyService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async getCompanyPolicy(companyId: string, tx: Transaction = this.db) {
    const company = found(
      await tx.company.findUnique({ where: { id: companyId } }),
      'Company',
    );
    const policy = await tx.companyPerDiemPolicy.findUnique({
      where: { companyId },
    });
    return {
      ...(policy ?? {
        companyId,
        enabled: false,
        defaultDailyRate: decimal(0),
        departureDayPercent: decimal(75),
        fullDayPercent: decimal(100),
        returnDayPercent: decimal(75),
        requireOvernightTravel: true,
        autoSuggestOnTripCompletion: true,
      }),
      timezone: company.timezone,
    };
  }
  async getDriverConfig(
    companyId: string,
    driverId: string,
    tx: Transaction = this.db,
  ) {
    found(
      await tx.driver.findFirst({
        where: { companyId, id: driverId, deletedAt: null },
      }),
      'Driver',
    );
    return (
      (await tx.driverPerDiemConfig.findUnique({
        where: { companyId_driverId: { companyId, driverId } },
      })) ?? {
        companyId,
        driverId,
        enabled: true,
        policyMode: PerDiemPolicyMode.COMPANY_DEFAULT,
        customDailyRate: null,
        customDepartureDayPercent: null,
        customFullDayPercent: null,
        customReturnDayPercent: null,
      }
    );
  }
  /**
   * Resolve company defaults and an optional driver override. A trip without a driver receives disabled defaults, allowing planning summaries without inventing a payee.
   */
  async resolveEffectivePolicy(
    companyId: string,
    driverId: string | null,
    tx: Transaction = this.db,
  ): Promise<EffectivePerDiemPolicy> {
    const [company, driver] = await Promise.all([
      this.getCompanyPolicy(companyId, tx),
      driverId
        ? this.getDriverConfig(companyId, driverId, tx)
        : Promise.resolve({
            policyMode: PerDiemPolicyMode.COMPANY_DEFAULT,
            enabled: false,
            customDailyRate: null,
            customDepartureDayPercent: null,
            customFullDayPercent: null,
            customReturnDayPercent: null,
          }),
    ]);
    const custom = driver.policyMode === PerDiemPolicyMode.CUSTOM;
    return {
      enabled: company.enabled && driver.enabled,
      dailyRate: custom ? driver.customDailyRate! : company.defaultDailyRate,
      departureDayPercent: custom
        ? driver.customDepartureDayPercent!
        : company.departureDayPercent,
      fullDayPercent: custom
        ? driver.customFullDayPercent!
        : company.fullDayPercent,
      returnDayPercent: custom
        ? driver.customReturnDayPercent!
        : company.returnDayPercent,
      requireOvernightTravel: company.requireOvernightTravel,
      autoSuggestOnTripCompletion: company.autoSuggestOnTripCompletion,
      source: custom
        ? PerDiemPolicySource.DRIVER_OVERRIDE
        : PerDiemPolicySource.COMPANY_DEFAULT,
      timezone: company.timezone,
    };
  }
  saveCompanyPolicy(a: Actor, input: CompanyPerDiemPolicyDto) {
    requirePerDiemManager(a);
    if (input.enabled) positive(input.defaultDailyRate, 'Daily rate');
    for (const value of [
      input.departureDayPercent,
      input.fullDayPercent,
      input.returnDayPercent,
    ])
      percentOf(1, value);
    return this.db.transaction(async (tx) => {
      const old = await this.getCompanyPolicy(a.companyId, tx);
      const row = await tx.companyPerDiemPolicy.upsert({
        where: { companyId: a.companyId },
        create: { ...input, companyId: a.companyId },
        update: input,
      });
      await this.audit.write(
        tx,
        a,
        'CompanyPerDiemPolicy',
        a.companyId,
        'POLICY_CHANGED',
        {
          oldValue: JSON.parse(JSON.stringify(old)),
          newValue: JSON.parse(JSON.stringify(row)),
        },
      );
      return row;
    });
  }
  async saveDriverConfig(
    a: Actor,
    driverId: string,
    input: DriverPerDiemConfigDto,
    tx: Transaction = this.db,
  ) {
    requirePerDiemManager(a);
    const old = await this.getDriverConfig(a.companyId, driverId, tx);
    const custom = input.policyMode === PerDiemPolicyMode.CUSTOM;
    if (custom) {
      invariant(
        input.customDailyRate != null &&
          input.customDepartureDayPercent != null &&
          input.customFullDayPercent != null &&
          input.customReturnDayPercent != null,
        ErrorCode.VALIDATION_ERROR,
        'Enter a custom daily rate and all three percentages.',
        422,
      );
      positive(input.customDailyRate!, 'Custom daily rate');
      for (const v of [
        input.customDepartureDayPercent!,
        input.customFullDayPercent!,
        input.customReturnDayPercent!,
      ])
        percentOf(1, v);
    }
    const values = {
      enabled: input.enabled,
      policyMode: input.policyMode,
      customDailyRate: custom ? input.customDailyRate : null,
      customDepartureDayPercent: custom
        ? input.customDepartureDayPercent
        : null,
      customFullDayPercent: custom ? input.customFullDayPercent : null,
      customReturnDayPercent: custom ? input.customReturnDayPercent : null,
    };
    const row = await tx.driverPerDiemConfig.upsert({
      where: { companyId_driverId: { companyId: a.companyId, driverId } },
      create: { ...values, companyId: a.companyId, driverId },
      update: values,
    });
    await this.audit.write(
      tx,
      a,
      'DriverPerDiemConfig',
      driverId,
      'DRIVER_POLICY_CHANGED',
      {
        oldValue: JSON.parse(JSON.stringify(old)),
        newValue: JSON.parse(JSON.stringify(row)),
      },
    );
    return row;
  }
  updateDriverConfig(
    a: Actor,
    driverId: string,
    input: DriverPerDiemConfigDto,
  ) {
    return this.db.transaction((tx) =>
      this.saveDriverConfig(a, driverId, input, tx),
    );
  }
}
