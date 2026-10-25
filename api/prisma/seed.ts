import { calculatePerDiems } from '../src/modules/per-diems/per-diem-calculator.js';
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { buildSegments } from '../src/common/domain/route.js';
import { money, decimal, splitMoney } from '../src/common/domain/money.js';
import { settlementTotals } from '../src/common/domain/finance.js';
import { hash, argon2id } from 'argon2';
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
if (process.env.NODE_ENV === 'production')
  throw new Error('Development seed is disabled in production');
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
function id(key: string) {
  const hash = createHash('sha256')
    .update(`haulledger-development:${key}`)
    .digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
const companyId = id('company');
const ownerId = id('owner');
const day = (n: number) => new Date(Date.UTC(2026, 9, n));
try {
  const existing = await db.company.findUnique({ where: { id: companyId } });
  if (existing) {
    console.log(
      JSON.stringify({
        message:
          'Development company already exists; seed left existing records unchanged.',
        companyId,
        ownerId,
      }),
    );
  } else
    await db.$transaction(
      async (tx) => {
        await tx.company.create({
          data: {
            id: companyId,
            name: 'Summit Transport LLC',
            dotNumber: '3827410',
            mcNumber: 'MC-1428851',
            email: 'operations@example.test',
            timezone: 'America/Chicago',
            currency: 'USD',
            operatingCostPerMile: '0.15',
          },
        });
        for (const [key, firstName, role] of [
          ['owner', 'Jordan', 'OWNER'],
          ['dispatcher', 'Casey', 'DISPATCHER'],
          ['accountant', 'Morgan', 'ACCOUNTANT'],
          ['viewer', 'Avery', 'VIEWER'],
        ] as const) {
          const passwordHash = await hash('Haulledger1', {
            type: argon2id,
            memoryCost: 19456,
            timeCost: 2,
            parallelism: 1,
          });

          await tx.user.create({
            data: {
              id: id(key),
              companyId,
              firstName,
              lastName: 'Demo',
              email: `${key}@example.test`,
              loginEmail: `${key}@example.test`,
              passwordHash,
              role,
            },
          });
        }
        await tx.companyPerDiemPolicy.create({ data: { companyId, enabled: true, defaultDailyRate: '80' } });
        const driverNames = [
          ['John', 'Miller'],
          ['Maria', 'Garcia'],
          ['David', 'Brown'],
          ['Robert', 'Miller'],
          ['Linda', 'Davis'],
          ['Mike', 'Martinez'],
          ['Sarah', 'Anderson'],
          ['Daniel', 'Thomas'],
        ];
        for (let i = 0; i < 6; i++)
          await tx.truck.create({
            data: {
              id: id(`truck-${i}`),
              companyId,
              unitNumber: `TRK-${101 + i}`,
              make: ['Freightliner', 'Volvo', 'Kenworth'][i % 3],
              model: 'Sleeper',
              year: 2022 + (i % 3),
              odometer: 185000 + i * 22000,
              averageMpg: '6.8',
              status: 'AVAILABLE',
            },
          });
        for (let i = 0; i < 8; i++) {
          await tx.trailer.create({
            data: {
              id: id(`trailer-${i}`),
              companyId,
              unitNumber: `TRL-${201 + i}`,
              type: i % 3 === 0 ? 'REEFER' : 'DRY_VAN',
              year: 2022,
              make: 'Great Dane',
              status: 'AVAILABLE',
              registrationExpiration: day(31),
            },
          });
          await tx.driver.create({
            data: {
              id: id(`driver-${i}`),
              companyId,
              firstName: driverNames[i]![0]!,
              lastName: driverNames[i]![1]!,
              employeeNumber: `D-${101 + i}`,
              email: `driver${i + 1}@example.test`,
              phone: `555-010-${1000 + i}`,
              defaultPayMethod: 'PER_MILE',
              defaultPayRate: '0.65',
              perDiemConfig: { create: { enabled: i !== 6, policyMode: i === 5 ? 'CUSTOM' : 'COMPANY_DEFAULT', ...(i === 5 ? { customDailyRate: '75', customDepartureDayPercent: '75', customFullDayPercent: '100', customReturnDayPercent: '75' } : {}) } },
              cdlState: 'WI',
              status: 'ACTIVE',
            },
          });
        }
        const customerNames = [
          'Northstar Logistics',
          'Great Lakes Freight',
          'Midwest Supply',
          'Prairie Distribution',
          'Lakefront Foods',
          'Continental Brokerage',
          'Summit Produce',
          'Arrow Logistics',
          'Heartland Freight',
          'Keystone Shipping',
          'Evergreen Wholesale',
          'Atlas Distribution',
          'Bluewater Foods',
          'Central Transport Partners',
          'Gateway Logistics',
        ];
        for (let i = 0; i < 15; i++)
          await tx.customer.create({
            data: {
              id: id(`customer-${i}`),
              companyId,
              name: customerNames[i]!,
              type: i % 3 === 0 ? 'SHIPPER' : 'BROKER',
              contactName: `Accounts ${i + 1}`,
              email: `billing${i + 1}@example.test`,
              paymentTermsDays: 30,
            },
          });
        const vendors = [
          "Love's",
          'Pilot Flying J',
          'TA Truck Service',
          'CAT Scale',
          'FleetPride',
          'Speedco',
          'Shell',
          'BP',
          'Mobil',
          'Goodyear',
          'Michelin',
          'Great West Insurance',
          'Illinois Tollway',
          'Ohio Turnpike',
          'Indiana Toll Road',
          'Detroit Truck Repair',
          'Milwaukee Parts',
          'Cleveland Parking',
          'Wisconsin Diesel',
          'Roadside Assistance',
        ];
        for (let i = 0; i < 20; i++)
          await tx.vendor.create({
            data: {
              id: id(`vendor-${i}`),
              companyId,
              name: vendors[i]!,
              type: i < 3 ? 'FUEL' : i < 10 ? 'MAINTENANCE' : 'OTHER',
            },
          });
        for (const [key, name] of [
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
              id: id(`category-${key}`),
              companyId,
              name: name!,
              systemKey: key,
              isSystem: true,
            },
          });
        const stopRows: {
          id: string;
          companyId: string;
          loadId: string;
          sequence: number;
          type: 'PICKUP' | 'DELIVERY';
          city: string;
          state: string;
        }[] = [];
        for (let i = 0; i < 25; i++) {
          const loadId = id(`load-${i}`);
          const rate = money(2200 + i * 35);
          await tx.load.create({
            data: {
              id: loadId,
              companyId,
              loadNumber: `HL-${1001 + i}`,
              customerId: id(`customer-${i % 15}`),
              customerLoadNumber: `PO-${43000 + i}`,
              rate,
              commodity: i % 2 ? 'Packaged goods' : 'Food products',
              weightLb: 36000 + i * 100,
              equipmentRequired: 'DRY_VAN',
              estimatedRouteMiles: i % 2 ? 450 : 280,
              status:
                i < 20 ? 'DELIVERED' : i < 23 ? 'DISPATCHED' : 'AVAILABLE',
            },
          });
          stopRows.push(
            {
              id: id(`pickup-${i}`),
              companyId,
              loadId,
              sequence: 1,
              type: 'PICKUP',
              city: i % 2 ? 'Gary' : 'Chicago',
              state: i % 2 ? 'IN' : 'IL',
            },
            {
              id: id(`delivery-${i}`),
              companyId,
              loadId,
              sequence: 2,
              type: 'DELIVERY',
              city: i % 2 ? 'Cleveland' : 'Detroit',
              state: i % 2 ? 'OH' : 'MI',
            },
          );
        }
        await tx.loadStop.createMany({ data: stopRows });
        for (let i = 0; i < 15; i++) {
          const tripId = id(`trip-${i}`);
          const truckId = id(`truck-${i % 6}`);
          const driverId = id(`driver-${i % 8}`);
          const completed = i < 13;
          await tx.trip.create({
            data: {
              id: tripId,
              companyId,
              tripNumber: `T-${1001 + i}`,
              truckId,
              driverId,
              trailerId: id(`trailer-${i % 8}`),
              startLocation: 'Milwaukee, WI',
              startDate: day(i + 1),
              endDate: completed ? day(i + 2) : undefined,
              status: completed ? 'COMPLETED' : 'DISPATCHED',
            },
          });
          const indexes =
            i < 13
              ? [i, ...(i < 7 ? [i + 13] : [])]
              : i === 13
                ? [20, 21]
                : [22];
          for (const [index, loadIndex] of indexes.entries())
            await tx.tripLoad.create({
              data: {
                id: id(`link-${loadIndex}`),
                companyId,
                tripId,
                loadId: id(`load-${loadIndex}`),
                sequence: index + 1,
                status: completed ? 'COMPLETED' : 'DISPATCHED',
              },
            });
          const commercial = stopRows.filter((s) =>
            indexes.some((n) => id(`load-${n}`) === s.loadId),
          );
          const order = [
            { id: id(`trip-start-${i}`), loadStopId: null },
            ...commercial
              .filter((s) => s.type === 'PICKUP')
              .map((s) => ({ id: id(`physical-${s.id}`), loadStopId: s.id })),
            ...commercial
              .filter((s) => s.type === 'DELIVERY')
              .map((s) => ({ id: id(`physical-${s.id}`), loadStopId: s.id })),
          ];
          for (const [index, stop] of order.entries()) {
            const requirement = commercial.find(
              (s) => s.id === stop.loadStopId,
            );
            await tx.tripStop.create({
              data: {
                ...stop,
                companyId,
                tripId,
                type: requirement ? 'LOAD_STOP' : 'TRIP_START',
                plannedSequence: index + 1,
                actualSequence: completed ? index + 1 : null,
                location: requirement
                  ? `${requirement.city}, ${requirement.state}`
                  : 'Milwaukee, WI',
              },
            });
          }
          const segments = buildSegments(order, commercial);
          for (const [index, segment] of segments.entries()) {
            const { loadIds, ...values } = segment;
            const miles =
              segments.length === 4
                ? [92, 30, 250, 170][index]!
                : index === 0
                  ? 92
                  : 280;
            const segmentId = id(`segment-${i}-${index}`);
            await tx.tripSegment.create({
              data: {
                ...values,
                id: segmentId,
                companyId,
                tripId,
                plannedMiles: miles,
                actualMiles: completed ? miles : null,
                plannedMilesSource: 'MANUAL',
                actualMilesSource: completed ? 'DRIVER_ODOMETER' : undefined,
              },
            });
            if (loadIds.length)
              await tx.tripSegmentLoad.createMany({
                data: loadIds.map((loadId) => ({
                  companyId,
                  loadId,
                  tripSegmentId: segmentId,
                })),
              });
          }
          const fuelExpense = id(`fuel-expense-${i}`);
          await tx.expense.create({
            data: {
              id: fuelExpense,
              companyId,
              categoryId: id('category-FUEL'),
              truckId,
              driverId,
              tripId,
              date: day(i + 1),
              amount: '420.00',
              paidBy: 'COMPANY',
              description: 'Diesel purchase',
              allocationMethod: 'EQUAL',
            },
          });
          await tx.fuelTransaction.create({
            data: {
              id: id(`fuel-${i}`),
              companyId,
              expenseId: fuelExpense,
              truckId,
              driverId,
              tripId,
              vendorId: id(`vendor-${i % 3}`),
              date: day(i + 1),
              city: 'Chicago',
              state: 'IL',
              gallons: '120.000',
              pricePerGallon: '3.5000',
              totalAmount: '420.00',
            },
          });
          const tollId = id(`toll-${i}`);
          await tx.expense.create({
            data: {
              id: tollId,
              companyId,
              categoryId: id('category-TOLLS'),
              truckId,
              driverId,
              tripId,
              date: day(i + 1),
              amount: '30.00',
              paidBy: 'COMPANY',
              description: 'Route tolls',
              allocationMethod: 'EQUAL',
            },
          });
          for (const [expenseId, amount] of [
            [fuelExpense, '420'],
            [tollId, '30'],
          ] as const) {
            const portions = splitMoney(
              amount,
              indexes.map(() => 1),
            );
            for (const [index, loadIndex] of indexes.entries())
              await tx.expenseAllocation.create({
                data: {
                  companyId,
                  expenseId,
                  loadId: id(`load-${loadIndex}`),
                  method: 'EQUAL',
                  amount: portions[index]!,
                  percentage: decimal(100).div(indexes.length),
                },
              });
          }
          await tx.perDiemEntry.create({
            data: {
              id: id(`perdiem-${i}`),
              companyId,
              driverId,
              tripId,
              date: day(i + 1),
              baseRate: '80',
              percentage: '75',
              dayType: 'DEPARTURE',
              policySource: 'COMPANY_DEFAULT',
              amount: '60',
              status: 'APPROVED',
            },
          });
          await tx.tripJurisdictionMileage.createMany({
            data: [
              {
                companyId,
                tripId,
                truckId,
                date: day(i + 1),
                jurisdiction: 'WI',
                totalMiles: 92,
                taxableMiles: 92,
                source: 'MANUAL',
              },
              {
                companyId,
                tripId,
                truckId,
                date: day(i + 1),
                jurisdiction: 'IL',
                totalMiles: 280,
                taxableMiles: 280,
                source: 'MANUAL',
              },
            ],
          });
        }
        for (let i = 0; i < 6; i++) {
          const expenseId = id(`maintenance-expense-${i}`);
          await tx.expense.create({
            data: {
              id: expenseId,
              companyId,
              categoryId: id('category-MAINTENANCE'),
              truckId: id(`truck-${i}`),
              vendorId: id('vendor-5'),
              date: day(2 + i),
              amount: '350',
              description: 'Oil and filter service',
            },
          });
          await tx.maintenanceRecord.create({
            data: {
              id: id(`maintenance-${i}`),
              companyId,
              expenseId,
              truckId: id(`truck-${i}`),
              vendorId: id('vendor-5'),
              serviceType: 'Oil and filter',
              serviceDate: day(2 + i),
              cost: '350',
              nextDueMiles: 210000 + i * 22000,
            },
          });
          await tx.maintenanceSchedule.create({
            data: {
              companyId,
              truckId: id(`truck-${i}`),
              serviceType: 'Oil and filter',
              intervalMiles: 25000,
              nextDueMileage: 210000 + i * 22000,
            },
          });
        }
        for (let i = 0; i < 10; i++) {
          const invoiceId = id(`invoice-${i}`);
          const rate = money(2200 + i * 35);
          const paid = i < 5;
          await tx.invoice.create({
            data: {
              id: invoiceId,
              companyId,
              customerId: id(`customer-${i % 15}`),
              invoiceNumber: `INV-${1001 + i}`,
              invoiceDate: day(15),
              dueDate: new Date(Date.UTC(2026, 10, 14)),
              subtotal: rate,
              total: rate,
              status: paid ? 'PARTIALLY_PAID' : 'SENT',
            },
          });
          await tx.invoiceLineItem.create({
            data: {
              companyId,
              invoiceId,
              loadId: id(`load-${i}`),
              description: `Freight HL-${1001 + i}`,
              quantity: 1,
              rate,
              amount: rate,
            },
          });
          await tx.load.update({
            where: { id: id(`load-${i}`) },
            data: { status: 'INVOICED' },
          });
          if (paid) {
            const paymentId = id(`payment-${i}`);
            await tx.payment.create({
              data: {
                id: paymentId,
                companyId,
                customerId: id(`customer-${i % 15}`),
                paymentDate: day(20),
                amount: '1000',
                method: 'ACH',
              },
            });
            await tx.paymentAllocation.create({
              data: { companyId, paymentId, invoiceId, amount: '1000' },
            });
          }
        }
        for (let i = 0; i < 5; i++) {
          const settlementId = id(`settlement-${i}`);
          const lines = [
            {
              type: 'LOAD_PAY' as const,
              loadId: id(`load-${i}`),
              amount: money(300),
              description: 'Confirmed freight pay',
            },
            {
              type: 'PER_DIEM' as const,
              perDiemId: id(`perdiem-${i}`),
              amount: money(69),
              description: 'Daily per diem',
            },
          ];
          await tx.driverSettlement.create({
            data: {
              id: settlementId,
              companyId,
              driverId: id(`driver-${i}`),
              settlementNumber: `SET-${1001 + i}`,
              periodStart: day(1),
              periodEnd: day(15),
              status: 'PAID',
              paidDate: day(20),
              ...settlementTotals(lines),
            },
          });
          await tx.settlementLineItem.createMany({
            data: lines.map((line) => ({ ...line, companyId, settlementId })),
          });
          await tx.perDiemEntry.update({
            where: { id: id(`perdiem-${i}`) },
            data: { settlementId, status: 'SETTLED' },
          });
        }
        for (const [key, value] of [
          ['load', 1025],
          ['trip', 1015],
          ['invoice', 1010],
          ['settlement', 1005],
        ] as const)
          await tx.companySequence.create({ data: { companyId, key, value } });
        const docId = id('document');
        await tx.document.create({
          data: {
            id: docId,
            companyId,
            type: 'RATE_CONFIRMATION',
            fileName: 'sample-rate-confirmation.pdf',
            storageKey: `${companyId}/development/sample-rate-confirmation.pdf`,
            mimeType: 'application/pdf',
            status: 'UPLOADED',
            loadId: id('load-23'),
          },
        });
        const inbox = await tx.inboxItem.create({
          data: {
            companyId,
            source: 'UPLOAD',
            documentId: docId,
            status: 'NEEDS_REVIEW',
            rawText: 'Development example; no binary file is uploaded.',
          },
        });
        await tx.extractionResult.create({
          data: {
            companyId,
            inboxItemId: inbox.id,
            field: 'rate',
            extractedValue: '2500.00',
            confidence: '0.91',
            confirmed: false,
          },
        });
        const exampleTrip = await tx.trip.create({ data: { companyId, tripNumber: 'T-208', driverId: id('driver-0'), truckId: id('truck-0'), status: 'COMPLETED', startLocation: 'Chicago, IL', endLocation: 'Dallas, TX', actualStartDate: new Date('2026-10-20T14:00:00Z'), actualEndDate: new Date('2026-10-23T20:00:00Z') } });
        const example = calculatePerDiems({ enabled: true, dailyRate: decimal(80), departureDayPercent: decimal(75), fullDayPercent: decimal(100), returnDayPercent: decimal(75), requireOvernightTravel: true, autoSuggestOnTripCompletion: true, source: 'COMPANY_DEFAULT', timezone: 'America/Chicago' }, exampleTrip.actualStartDate, exampleTrip.actualEndDate);
        await tx.perDiemEntry.createMany({ data: example.entries.map(entry => ({ ...entry, companyId, driverId: exampleTrip.driverId, tripId: exampleTrip.id, policySource: 'COMPANY_DEFAULT' })) });
        console.log(
          JSON.stringify({
            message: 'Development seed created',
            companyId,
            ownerId,
            trucks: 6,
            trailers: 8,
            drivers: 8,
            customers: 15,
            vendors: 20,
            loads: 25,
            trips: 15,
          }),
        );
      },
      { timeout: 120000 },
    );
} finally {
  await db.$disconnect();
}
