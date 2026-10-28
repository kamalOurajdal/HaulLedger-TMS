import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Actor } from '../../modules/auth/actor.js';
import { Role } from '../../modules/auth/auth.enums.js';
import type { Area } from '../decorators/current-user.js';
@Injectable()
export class RoleGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>('public', [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const { actor, method } = context
      .switchToHttp()
      .getRequest<{ actor?: Actor; method: string }>();
    if (!actor) throw new ForbiddenException();
    if (actor.role === Role.OWNER || actor.role === Role.ADMIN) return true;
    if (
      this.reflector.getAllAndOverride<Area>('area', [
        context.getHandler(),
        context.getClass(),
      ]) === 'self'
    )
      return true;
    if (actor.role === Role.DRIVER)
      throw new ForbiddenException('Driver self-service is not enabled.');
    const area = this.reflector.getAllAndOverride<Area>('area', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!area || area === 'admin') throw new ForbiddenException();
    if (method === 'GET' || method === 'HEAD') return true;
    if (
      actor.role === Role.DISPATCHER &&
      ['dispatch', 'documents'].includes(area)
    )
      return true;
    if (
      actor.role === Role.ACCOUNTANT &&
      ['accounting', 'documents', 'reports'].includes(area)
    )
      return true;
    throw new ForbiddenException('Your role cannot perform this operation.');
  }
}
