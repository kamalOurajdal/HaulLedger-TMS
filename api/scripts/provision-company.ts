import 'dotenv/config';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { isEmail } from 'class-validator';
const { values } = parseArgs({
  options: {
    name: { type: 'string' },
    'owner-email': { type: 'string' },
    'owner-subject': { type: 'string' },
    'first-name': { type: 'string' },
    'last-name': { type: 'string' },
  },
});
if (
  !values.name ||
  !values['owner-email'] ||
  !isEmail(values['owner-email']) ||
  !values['owner-subject']
) {
  throw new Error(
    'Usage: npm run company:provision -- --name "Carrier LLC" --owner-email owner@example.com --owner-subject "verified-idp-subject" --first-name First --last-name Last',
  );
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
// Trusted operator command, deliberately outside tenant-scoped HTTP administration.
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
try {
  const result = await db.$transaction(async (tx) => {
    const company = await tx.company.create({ data: { name: values.name! } });
    const owner = await tx.user.create({
      data: {
        companyId: company.id,
        firstName: values['first-name'] ?? 'Company',
        lastName: values['last-name'] ?? 'Owner',
        email: values['owner-email']!,
        authSubject: values['owner-subject']!,
        role: 'OWNER',
      },
    });
    for (const [systemKey, name] of [
      ['FUEL', 'Diesel'],
      ['DEF', 'DEF'],
      ['MAINTENANCE', 'Maintenance'],
      ['TOLLS', 'Tolls'],
      ['PARKING', 'Parking'],
      ['INSURANCE', 'Insurance'],
      ['FACTORING', 'Factoring fees'],
      ['OTHER', 'Other expenses'],
    ])
      await tx.expenseCategory.create({
        data: {
          companyId: company.id,
          systemKey: systemKey!,
          name: name!,
          isSystem: true,
        },
      });
    return { companyId: company.id, ownerId: owner.id };
  });
  console.log(JSON.stringify(result));
} finally {
  await db.$disconnect();
}
