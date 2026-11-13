import { recordSorts, tableSort } from '../../common/query/table-sorting.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, PartialType } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { Bool, Choice, Email, Text } from '../../common/dto/fields.js';
import { PageQuery, pageArgs, paged } from '../../common/dto/query.dto.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Role } from '../auth/auth.enums.js';

import type { Actor } from '../auth/actor.js';
export class CreateUserDto {
  @Text() firstName: string;
  @Text() lastName: string;
  @Email(true) email: string;
  @Choice(Role, true) role: Role;
  @Bool() active?: boolean;
  @Text(false) authSubject?: string;
}
export class UpdateUserDto extends PartialType(CreateUserDto, {
  skipNullProperties: false,
}) {}
const selection = {
  id: true,
  companyId: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} as const;
@Injectable()
class UsersService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async list(a: Actor, q: PageQuery) {
    const where = { companyId: a.companyId };
    const [rows, total] = await Promise.all([
      this.db.user.findMany({
        where,
        select: selection,
        ...pageArgs(q),
        ...tableSort(recordSorts, q.sortBy, q.sortOrder),
      }),
      this.db.user.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.user.findFirst({
        where: { companyId: a.companyId, id },
        select: selection,
      }),
      'User',
    );
  }
  create(a: Actor, d: CreateUserDto) {
    invariant(
      a.role === Role.OWNER || d.role !== Role.OWNER,
      ErrorCode.FORBIDDEN,
      'Only an owner can create another owner.',
      403,
    );
    return this.db.user.create({
      data: { ...d, companyId: a.companyId },
      select: selection,
    });
  }
  async update(a: Actor, id: string, d: UpdateUserDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.user.findFirst({ where: { id, companyId: a.companyId } }),
        'User',
      );
      invariant(
        a.role === Role.OWNER ||
          (old.role !== Role.OWNER && d.role !== Role.OWNER),
        ErrorCode.FORBIDDEN,
        'Only owners may change an owner.',
        403,
      );
      if (
        old.role === Role.OWNER &&
        old.active &&
        (d.active === false || (d.role && d.role !== Role.OWNER))
      )
        invariant(
          (await tx.user.count({
            where: { companyId: a.companyId, role: Role.OWNER, active: true },
          })) > 1,
          ErrorCode.LAST_OWNER,
          'A company must retain an active owner.',
        );
      const email = d.email?.trim().toLowerCase();
      if (email && old.passwordHash) {
        invariant(
          !(await tx.user.findFirst({
            where: {
              id: { not: id },
              email: { equals: email, mode: 'insensitive' },
            },
          })),
          ErrorCode.EMAIL_EXISTS,
          'This email is already registered.',
          409,
        );
      }
      if (email || d.active === false || d.role)
        await tx.authSession.updateMany({
          where: { companyId: a.companyId, userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      return tx.user.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...d,
          ...(email
            ? { email, ...(old.passwordHash ? { loginEmail: email } : {}) }
            : {}),
        },
        select: selection,
      });
    });
  }
}
@ApiTags('users')
@ApiBearerAuth()
@AreaAccess('admin')
@Controller('users')
class UsersController {
  constructor(@Inject(UsersService) private readonly service: UsersService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: PageQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateUserDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateUserDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Delete(':id') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.update(a, id, { active: false });
  }
}
@Module({ controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
