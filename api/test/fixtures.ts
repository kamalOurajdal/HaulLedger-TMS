import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../src/database/prisma.service.js';
export async function fixture(db: PrismaService) {
  const company = await db.company.create({
    data: { name: `Test ${randomUUID()}`, operatingCostPerMile: '0.1' },
  });
  const companyId = company.id;
  const user = await db.user.create({
    data: {
      companyId,
      firstName: 'Test',
      lastName: 'Owner',
      email: `${randomUUID()}@example.test`,
      role: 'OWNER',
    },
  });
  const actor = { id: user.id, companyId, role: user.role };
  const customer = await db.customer.create({
    data: { companyId, name: 'Test Customer' },
  });
  const truck = await db.truck.create({
    data: { companyId, unitNumber: '101' },
  });
  const driver = await db.driver.create({
    data: {
      companyId,
      firstName: 'Test',
      lastName: 'Driver',
      defaultPayRate: '0.65',
    },
  });
  const trailer = await db.trailer.create({
    data: { companyId, unitNumber: '201' },
  });
  const categories: Record<string, string> = {};
  for (const key of ['FUEL', 'DEF', 'MAINTENANCE', 'PARKING', 'OTHER']) {
    const category = await db.expenseCategory.create({
      data: { companyId, name: key, systemKey: key, isSystem: true },
    });
    categories[key] = category.id;
  }
  return { company, actor, customer, truck, driver, trailer, categories };
}
export const loadInput = (customerId: string, rate = '2500.00') => ({
  customerId,
  rate,
  status: 'AVAILABLE' as const,
  stops: [
    { type: 'PICKUP' as const, city: 'Chicago', state: 'IL' },
    { type: 'DELIVERY' as const, city: 'Detroit', state: 'MI' },
  ],
});
export const date = new Date('2026-10-10T00:00:00.000Z');
