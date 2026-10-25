import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { found } from '../../common/domain/domain-error.js';
import { pageArgs, paged } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateVendorDto,
  UpdateVendorDto,
  VendorQuery,
} from './vendors.dto.js';
@Injectable()
export class VendorService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async list(actor: Actor, query: VendorQuery) {
    const where = {
      companyId: actor.companyId,
      status: query.status,
      name: query.search
        ? { contains: query.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.vendor.findMany({ where, ...pageArgs(query) }),
      this.db.vendor.count({ where }),
    ]);
    return paged(rows, total, query);
  }
  async get(actor: Actor, id: string) {
    return found(
      await this.db.vendor.findFirst({
        where: { id, companyId: actor.companyId },
      }),
      'Vendor',
    );
  }
  create(actor: Actor, input: CreateVendorDto) {
    return this.db.vendor.create({
      data: { ...input, companyId: actor.companyId },
    });
  }
  async update(actor: Actor, id: string, input: UpdateVendorDto) {
    await this.get(actor, id);
    return this.db.vendor.update({
      where: { companyId_id: { companyId: actor.companyId, id } },
      data: input,
    });
  }
  deactivate(actor: Actor, id: string) {
    return this.update(actor, id, { status: 'INACTIVE' });
  }
}
