import { UnauthorizedException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApplication } from '../src/config/application.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { IdentityProvider } from '../src/modules/auth/identity.provider.js';
import { fixture, loadInput } from './fixtures.js';
let app: INestApplication;
let db: PrismaService;
let f: Awaited<ReturnType<typeof fixture>>;
let other: Awaited<ReturnType<typeof fixture>>;
let viewerId: string;
let dispatcherId: string;
const tokenUsers = new Map<string, string>();
beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdentityProvider)
    .useValue({
      verify: async (token: string) => {
        const id = tokenUsers.get(token);
        if (!id) throw new UnauthorizedException('Invalid access token.');
        return { developmentUserId: id };
      },
    })
    .compile();
  app = module.createNestApplication({ logger: false });
  configureApplication(app);
  await app.init();
  db = app.get(PrismaService);
  f = await fixture(db);
  other = await fixture(db);
  tokenUsers.set('owner', f.actor.id);
  tokenUsers.set('other', other.actor.id);
  viewerId = (
    await db.user.create({
      data: {
        companyId: f.actor.companyId,
        firstName: 'View',
        lastName: 'Only',
        email: 'viewer@example.test',
        role: 'VIEWER',
      },
    })
  ).id;
  dispatcherId = (
    await db.user.create({
      data: {
        companyId: f.actor.companyId,
        firstName: 'Dispatch',
        lastName: 'Only',
        email: 'dispatch@example.test',
        role: 'DISPATCHER',
      },
    })
  ).id;
  tokenUsers.set('viewer', viewerId);
  tokenUsers.set('dispatcher', dispatcherId);
});
afterAll(async () => {
  await app?.close();
});
const api = () => request(app.getHttpServer());
describe('HTTP contract and security', () => {
  it('serves public health and correlation headers', async () => {
    const res = await api()
      .get('/api/v1/health')
      .set('x-request-id', 'test-correlation')
      .expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-request-id']).toBe('test-correlation');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
  it('boots OpenAPI with workflow routes and DTO schemas', async () => {
    const res = await api().get('/api/docs-json').expect(200);
    expect(res.body.paths['/api/v1/loads/{id}/dispatch']).toBeDefined();
    expect(res.body.components.schemas.CreateLoadDto).toBeDefined();
    expect(res.body.paths['/api/v1/loads/stats']).toBeDefined();
    expect(res.body.paths['/api/v1/dashboard']).toBeDefined();
    expect(res.body.paths['/api/v1/payments/{id}'].delete).toBeDefined();
    expect(res.body.paths['/api/v1/payments/{id}/reverse']).toBeUndefined();
    expect(res.body.paths['/api/v1/invoices/{id}/void']).toBeUndefined();
    for (const resource of ['expenses', 'fuel', 'maintenance'])
      expect(res.body.paths[`/api/v1/${resource}/{id}/void`]).toBeUndefined();
    expect(res.body.paths['/api/v1/search']).toBeDefined();
    expect(
      Object.keys(res.body.paths).some((path) => path.includes('/workspace')),
    ).toBe(false);
    expect(res.body.components.securitySchemes.bearer).toBeDefined();
    expect(JSON.stringify(res.body)).not.toMatch(/ifta/i);
  });
  // Regression coverage for removed endpoints; no legacy runtime routes remain.
  it('rejects retired reporting endpoints', async () => {
    for (const path of ['/ifta/summary', '/ifta/quarters', '/reports/ifta']) {
      await api()
        .get('/api/v1' + path)
        .set('Authorization', 'Bearer owner')
        .expect(404);
    }
    // Workspace routes are retired; all reads belong to feature controllers.
    for (const path of [
      '/workspace/ifta-quarters',
      '/workspace/ifta-mileage',
    ]) {
      const response = await api()
        .get('/api/v1' + path)
        .set('Authorization', 'Bearer owner')
        .expect(404);
      expect(response.body.code).toBe('NOT_FOUND');
    }
    await api()
      .post('/api/v1/ifta/prepare')
      .set('Authorization', 'Bearer owner')
      .send({ year: 2026, quarter: 4 })
      .expect(404);
    const dashboard = await api()
      .get('/api/v1/dashboard')
      .set('Authorization', 'Bearer owner')
      .expect(200);
    expect(dashboard.body.finance).toBeDefined();
    expect(dashboard.body).not.toHaveProperty('iftaExceptions');
  });
  it('serves feature lists, stats, and details through their own controllers', async () => {
    for (const resource of [
      'loads',
      'trips',
      'trucks',
      'trailers',
      'drivers',
      'customers',
      'vendors',
      'expenses',
      'expense-categories',
      'fuel',
      'maintenance',
      'maintenance-schedules',
      'invoices',
      'payments',
      'settlements',
      'documents',
      'inbox',
      'per-diems',
    ]) {
      const response = await api()
        .get('/api/v1/' + resource)
        .auth('owner', { type: 'bearer' })
        .query({ pageSize: 1 })
        .expect(200);
      expect(response.body.meta.pageSize).toBe(1);
      expect(Array.isArray(response.body.data)).toBe(true);
    }
    for (const resource of [
      'loads',
      'trips',
      'trucks',
      'trailers',
      'drivers',
      'expenses',
      'fuel',
      'maintenance',
      'invoices',
      'payments',
      'settlements',
    ]) {
      await api()
        .get(`/api/v1/${resource}/stats`)
        .auth('owner', { type: 'bearer' })
        .expect(200);
    }
    const detail = await api()
      .get(`/api/v1/customers/${f.customer.id}`)
      .auth('owner', { type: 'bearer' })
      .expect(200);
    expect(detail.body.data.id).toBe(f.customer.id);
    expect(detail.body.data.financials).toHaveProperty('revenue');
    expect(detail.body).not.toHaveProperty('financials');
    await api()
      .get(`/api/v1/customers/${other.customer.id}`)
      .auth('owner', { type: 'bearer' })
      .expect(404);
    const search = await api()
      .get('/api/v1/search')
      .auth('owner', { type: 'bearer' })
      .query({ search: 'Test Customer' })
      .expect(200);
    expect(search.body).toContainEqual(
      expect.objectContaining({
        detail: 'customers',
        link: `/customers/${f.customer.id}`,
      }),
    );
    expect(search.body).not.toContainEqual(
      expect.objectContaining({ link: `/customers/${other.customer.id}` }),
    );
    await api()
      .get('/api/v1/loads')
      .auth('owner', { type: 'bearer' })
      .query({ status: 'UNKNOWN' })
      .expect(400);
    await api()
      .get('/api/v1/loads')
      .auth('owner', { type: 'bearer' })
      .query({ sortBy: 'constructor' })
      .expect(400);
    await api()
      .get('/api/v1/workspace/loads')
      .auth('owner', { type: 'bearer' })
      .expect(404);
  });
  it('rejects absent and invalid authentication', async () => {
    expect((await api().get('/api/v1/loads').expect(401)).body.code).toBe(
      'UNAUTHORIZED',
    );
    await api()
      .get('/api/v1/loads')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
  });
  it('validates nested DTOs and forbids a forged tenant in the request body', async () => {
    const invalid = await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send({ ...loadInput(f.customer.id), companyId: other.actor.companyId })
      .expect(400);
    expect(invalid.body.code).toBe('VALIDATION_ERROR');
    await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send({ ...loadInput(f.customer.id), rate: 100 })
      .expect(400);
    await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send({
        ...loadInput(f.customer.id),
        stops: [{ type: 'PICKUP', city: 'Chicago', state: 'IL' }],
      })
      .expect(400);
  });
  it('returns decimal strings and paginated results', async () => {
    const created = await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send(loadInput(f.customer.id))
      .expect(201);
    expect(created.body.rate).toBe('2500');
    expect(created.body.stops).toHaveLength(2);
    expect(created.body.loadNumber).toMatch(/^HL-/);
    const page = await api()
      .get('/api/v1/loads?page=1&pageSize=1')
      .set('Authorization', 'Bearer owner')
      .expect(200);
    expect(page.body.meta.pageSize).toBe(1);
    expect(page.body.data).toHaveLength(1);
  });
  it('enforces tenant lookup and foreign-reference isolation over HTTP', async () => {
    const load = await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send(loadInput(f.customer.id))
      .expect(201);
    await api()
      .get(`/api/v1/loads/${load.body.id}`)
      .set('Authorization', 'Bearer other')
      .expect(404);
    await api()
      .patch(`/api/v1/loads/${load.body.id}`)
      .set('Authorization', 'Bearer other')
      .send({ notes: 'forged' })
      .expect(404);
    await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send(loadInput(other.customer.id))
      .expect(404);
  });
  it('permits viewer reads and denies viewer mutations', async () => {
    await api()
      .get('/api/v1/loads')
      .set('Authorization', 'Bearer viewer')
      .expect(200);
    await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer viewer')
      .send(loadInput(f.customer.id))
      .expect(403);
  });
  it('restricts dispatchers from accounting mutations and administration', async () => {
    await api()
      .post('/api/v1/expenses')
      .set('Authorization', 'Bearer dispatcher')
      .send({})
      .expect(403);
    await api()
      .get('/api/v1/users')
      .set('Authorization', 'Bearer dispatcher')
      .expect(403);
    await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer dispatcher')
      .send(loadInput(f.customer.id))
      .expect(201);
  });
  it('returns safe errors for invalid UUIDs and duplicate unit numbers', async () => {
    const invalid = await api()
      .get('/api/v1/loads/not-a-uuid')
      .set('Authorization', 'Bearer owner')
      .expect(400);
    expect(invalid.body.stack).toBeUndefined();
    const conflict = await api()
      .post('/api/v1/trucks')
      .set('Authorization', 'Bearer owner')
      .send({ unitNumber: '101' })
      .expect(409);
    expect(conflict.body.code).toBe('CONFLICT');
    expect(JSON.stringify(conflict.body)).not.toContain('Prisma');
  });
  it('honors configured CORS and rejects invalid pagination', async () => {
    const allowed = await api()
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:4200')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:4200',
    );
    const blocked = await api()
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted.example')
      .expect(200);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
    await api()
      .get('/api/v1/loads?pageSize=10000')
      .set('Authorization', 'Bearer owner')
      .expect(400);
  });
  it('preserves omitted fields in PATCH DTOs and rejects explicit nulls', async () => {
    const created = await api()
      .post('/api/v1/loads')
      .set('Authorization', 'Bearer owner')
      .send(loadInput(f.customer.id))
      .expect(201);
    const updated = await api()
      .patch(`/api/v1/loads/${created.body.id}`)
      .set('Authorization', 'Bearer owner')
      .send({ notes: 'Updated notes' })
      .expect(200);
    expect(updated.body.customerId).toBe(f.customer.id);
    expect(updated.body.rate).toBe('2500');
    await api()
      .patch(`/api/v1/loads/${created.body.id}`)
      .set('Authorization', 'Bearer owner')
      .send({ rate: null })
      .expect(400);
    await api()
      .post('/api/v1/users')
      .set('Authorization', 'Bearer owner')
      .send({ firstName: 'Missing', lastName: 'Email', role: 'VIEWER' })
      .expect(400);
  });
  it('does not expose identity-provider subjects in user responses', async () => {
    const result = await api()
      .get('/api/v1/users')
      .set('Authorization', 'Bearer owner')
      .expect(200);
    expect(
      result.body.data.every(
        (u: Record<string, unknown>) => !('authSubject' in u),
      ),
    ).toBe(true);
  });
  it('rate limits repeated requests with a safe response', async () => {
    let limited = false;
    for (let i = 0; i < 125; i++) {
      const res = await api().get('/api/v1/health');
      if (res.status === 429) {
        expect(res.body.code).toBe('RATE_LIMITED');
        limited = true;
        break;
      }
    }
    expect(limited).toBe(true);
  });
});

describe('per diem HTTP policy and review contract', () => {
  it('no longer exposes per diem rejection or settlement void endpoints', async () => {
    for (const path of [
      '/api/v1/per-diems/reject',
      `/api/v1/per-diems/${f.driver.id}/reject`,
      `/api/v1/settlements/${f.driver.id}/void`,
    ]) {
      await api()
        .post(path)
        .auth('owner', { type: 'bearer' })
        .send({})
        .expect(404);
    }
  });
  const policy = {
    enabled: true,
    defaultDailyRate: '80',
    departureDayPercent: '75',
    fullDayPercent: '100',
    returnDayPercent: '75',
    requireOvernightTravel: true,
    autoSuggestOnTripCompletion: true,
  };
  it('allows owner policy changes, validates decimal input and blocks dispatcher writes', async () => {
    await api()
      .patch('/api/v1/companies/current/per-diem-policy')
      .auth('owner', { type: 'bearer' })
      .send(policy)
      .expect(200);
    await api()
      .patch('/api/v1/companies/current/per-diem-policy')
      .auth('dispatcher', { type: 'bearer' })
      .send(policy)
      .expect(403);
    await api()
      .patch('/api/v1/companies/current/per-diem-policy')
      .auth('owner', { type: 'bearer' })
      .send({ ...policy, departureDayPercent: '101' })
      .expect(422);
    const result = await api()
      .get('/api/v1/companies/current/per-diem-policy')
      .auth('dispatcher', { type: 'bearer' })
      .expect(200);
    expect(result.body.defaultDailyRate).toBe('80');
  });
  it('saves a custom driver policy and clears custom values on inheritance', async () => {
    const url = `/api/v1/drivers/${f.driver.id}/per-diem-config`;
    await api()
      .patch(url)
      .auth('owner', { type: 'bearer' })
      .send({
        enabled: true,
        policyMode: 'CUSTOM',
        customDailyRate: '75',
        customDepartureDayPercent: '75',
        customFullDayPercent: '100',
        customReturnDayPercent: '75',
      })
      .expect(200);
    await api()
      .patch(url)
      .auth('owner', { type: 'bearer' })
      .send({
        enabled: true,
        policyMode: 'COMPANY_DEFAULT',
        customDailyRate: null,
        customDepartureDayPercent: null,
        customFullDayPercent: null,
        customReturnDayPercent: null,
      })
      .expect(200);
    const result = await api()
      .get(`/api/v1/drivers/${f.driver.id}/effective-per-diem-policy`)
      .auth('owner', { type: 'bearer' })
      .expect(200);
    expect(result.body).toMatchObject({
      dailyRate: '80',
      source: 'COMPANY_DEFAULT',
    });
    await api()
      .get(`/api/v1/drivers/${other.driver.id}/effective-per-diem-policy`)
      .auth('owner', { type: 'bearer' })
      .expect(404);
  });
  it('calculates authoritative amounts, refuses posted amount/status and audits approvals only on writes', async () => {
    const value = {
      driverId: f.driver.id,
      date: '2026-10-22',
      baseRate: '80',
      percentage: '75',
    };
    await api()
      .post('/api/v1/per-diems')
      .auth('owner', { type: 'bearer' })
      .send({ ...value, amount: '999', status: 'APPROVED' })
      .expect(400);
    const result = await api()
      .post('/api/v1/per-diems')
      .auth('owner', { type: 'bearer' })
      .send(value)
      .expect(201);
    expect(result.body).toMatchObject({
      amount: '60',
      status: 'SUGGESTED',
      dayType: 'MANUAL',
    });
    const id = result.body.id;
    await api()
      .post(`/api/v1/per-diems/${id}/approve`)
      .auth('dispatcher', { type: 'bearer' })
      .send({})
      .expect(403);
    await api()
      .post('/api/v1/per-diems/approve')
      .auth('other', { type: 'bearer' })
      .send({ ids: [id] })
      .expect(404);
    await api()
      .post('/api/v1/per-diems/approve')
      .auth('owner', { type: 'bearer' })
      .send({ ids: [id] })
      .expect(201);
    const count = await db.auditLog.count({
      where: { companyId: f.actor.companyId },
    });
    const read = await api()
      .get('/api/v1/per-diems')
      .auth('owner', { type: 'bearer' })
      .query({ status: 'APPROVED', driverId: f.driver.id })
      .expect(200);
    expect(read.body.data[0]).toMatchObject({
      id,
      driver: { firstName: 'Test' },
      approvedByUserId: f.actor.id,
    });
    expect(
      await db.auditLog.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(count);
  });
});
