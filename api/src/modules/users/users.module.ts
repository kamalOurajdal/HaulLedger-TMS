import {
  Module,
  Injectable,
  Inject,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, PartialType } from '@nestjs/swagger';
import { Text, Email, Bool, Choice } from '../../common/dto/fields.js';
import { Role } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import type { Actor } from '../auth/actor.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { PageQuery, pageArgs, paged } from '../../common/dto/query.dto.js';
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
      this.db.user.findMany({ where, select: selection, ...pageArgs(q) }),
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
      a.role === 'OWNER' || d.role !== 'OWNER',
      'FORBIDDEN',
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
        a.role === 'OWNER' || (old.role !== 'OWNER' && d.role !== 'OWNER'),
        'FORBIDDEN',
        'Only owners may change an owner.',
        403,
      );
      if (
        old.role === 'OWNER' &&
        old.active &&
        (d.active === false || (d.role && d.role !== 'OWNER'))
      )
        invariant(
          (await tx.user.count({
            where: { companyId: a.companyId, role: 'OWNER', active: true },
          })) > 1,
          'LAST_OWNER',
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
          'EMAIL_EXISTS',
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
