import {
  Body,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, ValidateNested } from 'class-validator';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import {
  Bool,
  Choice,
  DateInput,
  DecimalInput,
  Email,
  Integer,
  Text,
} from '../../common/dto/fields.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AllocationMethod } from '../expenses/expenses.enums.js';
import { PayMethod } from '../fleet/fleet.enums.js';

import type { Actor } from '../auth/actor.js';
import { CreateDriverDto, CreateTruckDto } from '../fleet/fleet.dto.js';
export class UpdateCompanyDto {
  @Text(false) name?: string;
  @Text(false) address?: string;
  @Text(false) city?: string;
  @Text(false) state?: string;
  @Text(false) zip?: string;
  @Integer(false, 0, 5) onboardingStep?: number;
  @DateInput(false) onboardingCompletedAt?: Date;
  @DecimalInput(false) defaultReimbursementPercent?: string;
  @DecimalInput(false) defaultDeductionPercent?: string;
  @DecimalInput(false, 4) targetProfitPerMile?: string;
  @Integer(false, 1, 365) complianceWarningDays?: number;
  @Text(false) dotNumber?: string;
  @Text(false) mcNumber?: string;
  @Text(false) phone?: string;
  @Email() email?: string;
  @Text(false, 100) timezone?: string;
  @DecimalInput(false, 4) operatingCostPerMile?: string;
  @Choice(AllocationMethod) defaultAllocationMethod?: AllocationMethod;
}
export class OnboardingDto {
  @Integer(true, 0, 4) step: number;
  @Bool() skip?: boolean;
  @ApiProperty({ required: false, type: UpdateCompanyDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateCompanyDto)
  company?: UpdateCompanyDto;
  @ApiProperty({ required: false, type: CreateTruckDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateTruckDto)
  truck?: CreateTruckDto;
  @ApiProperty({ required: false, type: CreateDriverDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateDriverDto)
  driver?: CreateDriverDto;
}
@Injectable()
class CompaniesService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async get(a: Actor) {
    return found(
      await this.db.company.findUnique({ where: { id: a.companyId } }),
      'Company',
    );
  }
  onboard(a: Actor, d: OnboardingDto) {
    return this.db.transaction(async (tx) => {
      const company = await tx.company.findUniqueOrThrow({
        where: { id: a.companyId },
      });
      invariant(
        company.onboardingStep === d.step && !company.onboardingCompletedAt,
        'ONBOARDING_CHANGED',
        'Reload to resume your current setup step.',
      );
      if (d.step === 0)
        invariant(
          d.company?.name?.trim(),
          'VALIDATION_ERROR',
          'Enter your company name.',
          422,
        );
      if (d.step === 1 && !d.skip) {
        invariant(
          d.truck,
          'VALIDATION_ERROR',
          'Enter your first truck or skip this step.',
          422,
        );
        await tx.truck.create({
          data: { ...d.truck!, companyId: a.companyId },
        });
      }
      if (d.company) this.validate(d.company);
      if (d.driver)
        for (const value of [
          d.driver.defaultDeductionPercent,
          d.driver.defaultReimbursementPercent,
          d.driver.defaultPayMethod === PayMethod.PERCENTAGE
            ? d.driver.defaultPayRate
            : undefined,
        ])
          invariant(
            value === undefined || Number(value) <= 100,
            'VALIDATION_ERROR',
            'Percentages cannot exceed 100.',
            422,
          );
      if (d.step === 2 && !d.skip) {
        invariant(
          d.driver,
          'VALIDATION_ERROR',
          'Enter your first driver or skip this step.',
          422,
        );
        invariant(
          !d.driver!.userId,
          'VALIDATION_ERROR',
          'User linking is available in driver settings.',
          422,
        );
        invariant(
          !d.driver!.perDiemConfig,
          'VALIDATION_ERROR',
          'Configure per diem in Driver settings after onboarding.',
          422,
        );
        const { perDiemConfig, ...driverData } = d.driver!;
        await tx.driver.create({
          data: { ...driverData, companyId: a.companyId },
        });
      }
      const settings = [0, 3].includes(d.step) ? (d.company ?? {}) : {};
      for (const value of [
        settings.defaultDeductionPercent,
        settings.defaultReimbursementPercent,
      ])
        invariant(
          value === undefined || Number(value) <= 100,
          'VALIDATION_ERROR',
          'Percentages cannot exceed 100.',
          422,
        );
      return tx.company.update({
        where: { id: a.companyId },
        data: {
          ...settings,
          onboardingStep: d.step + 1,
          onboardingCompletedAt: d.step === 4 ? new Date() : null,
        },
      });
    });
  }
  private validate(d: UpdateCompanyDto) {
    for (const value of [
      d.defaultDeductionPercent,
      d.defaultReimbursementPercent,
    ])
      invariant(
        value === undefined || Number(value) <= 100,
        'VALIDATION_ERROR',
        'Percentages cannot exceed 100.',
        422,
      );
    if (d.timezone) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: d.timezone });
      } catch {
        invariant(false, 'VALIDATION_ERROR', 'Invalid IANA timezone.', 422);
      }
    }
    invariant(
      !d.defaultAllocationMethod ||
        !isOneOf(d.defaultAllocationMethod, [
          AllocationMethod.MANUAL,
          AllocationMethod.NONE,
        ]),
      'VALIDATION_ERROR',
      'The company default must be an automatic allocation method.',
      422,
    );
  }
  update(a: Actor, d: UpdateCompanyDto) {
    this.validate(d);
    return this.db.company.update({ where: { id: a.companyId }, data: d });
  }
}
@ApiTags('companies')
@ApiBearerAuth()
@AreaAccess('admin')
@Controller('companies')
class CompaniesController {
  constructor(
    @Inject(CompaniesService) private readonly service: CompaniesService,
  ) {}
  @Get('current') get(@CurrentUser() a: Actor) {
    return this.service.get(a);
  }
  @Post('current/onboarding') onboard(
    @CurrentUser() a: Actor,
    @Body() d: OnboardingDto,
  ) {
    return this.service.onboard(a, d);
  }
  @Patch('current') update(
    @CurrentUser() a: Actor,
    @Body() d: UpdateCompanyDto,
  ) {
    return this.service.update(a, d);
  }
}
@Module({ controllers: [CompaniesController], providers: [CompaniesService] })
export class CompaniesModule {}
