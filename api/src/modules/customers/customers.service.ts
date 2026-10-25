import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { found } from '../../common/domain/domain-error.js';
import { pageArgs, paged } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateCustomerDto,
  UpdateCustomerDto,
  CustomerQuery,
} from './customers.dto.js';
@Injectable()
export class CustomerService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async list(actor: Actor, query: CustomerQuery) {
    const where = {
      companyId: actor.companyId,
      status: query.status,
      name: query.search
        ? { contains: query.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.customer.findMany({ where, ...pageArgs(query) }),
      this.db.customer.count({ where }),
    ]);
    return paged(rows, total, query);
  }
  async get(actor: Actor, id: string) {
    return found(
      await this.db.customer.findFirst({
        where: { id, companyId: actor.companyId },
      }),
      'Customer',
    );
  }
  create(actor: Actor, input: CreateCustomerDto) {
    return this.db.customer.create({
      data: { ...input, companyId: actor.companyId },
    });
  }
  async update(actor: Actor, id: string, input: UpdateCustomerDto) {
    await this.get(actor, id);
    return this.db.customer.update({
      where: { companyId_id: { companyId: actor.companyId, id } },
      data: input,
    });
  }
  deactivate(actor: Actor, id: string) {
    return this.update(actor, id, { status: 'INACTIVE' });
  }
}
