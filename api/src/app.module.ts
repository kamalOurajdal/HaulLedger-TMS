import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { validateEnvironment } from './config/environment.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CompaniesModule } from './modules/companies/companies.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { ExpensesModule } from './modules/expenses/expenses.module.js';
import { FleetModule } from './modules/fleet/fleet.module.js';
import { FuelModule } from './modules/fuel/fuel.module.js';
import { InboxModule } from './modules/inbox/inbox.module.js';
import { IntegrationsModule } from './modules/integrations/integrations.module.js';
import { InvoicesModule } from './modules/invoices/invoices.module.js';
import { LoadsModule } from './modules/loads/loads.module.js';
import { MaintenanceModule } from './modules/maintenance/maintenance.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { PerDiemsModule } from './modules/per-diems/per-diems.module.js';
import { ProfitabilityModule } from './modules/profitability/profitability.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { SettlementsModule } from './modules/settlements/settlements.module.js';
import { TripsModule } from './modules/trips/trips.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { VendorsModule } from './modules/vendors/vendors.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    DatabaseModule,
    DashboardModule,
    SearchModule,
    AuthModule,
    CompaniesModule,
    UsersModule,
    CustomersModule,
    VendorsModule,
    FleetModule,
    LoadsModule,
    TripsModule,
    ExpensesModule,
    FuelModule,
    MaintenanceModule,
    InvoicesModule,
    PaymentsModule,
    SettlementsModule,
    PerDiemsModule,
    DocumentsModule,
    InboxModule,
    ProfitabilityModule,
    IntegrationsModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
