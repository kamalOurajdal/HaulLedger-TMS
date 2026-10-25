import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Inject,
  UnauthorizedException,
} from '@nestjs/common';
import {
  PasswordAuthService,
  ACCESS_COOKIE,
} from '../../modules/auth/password-auth.service.js';
import { Reflector } from '@nestjs/core';
import { IdentityProvider } from '../../modules/auth/identity.provider.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../../modules/auth/actor.js';
import type { Request } from 'express';
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PasswordAuthService)
    private readonly passwords: PasswordAuthService,
    @Inject(IdentityProvider) private readonly identities: IdentityProvider,
    @Inject(PrismaService) private readonly db: PrismaService,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride<boolean>('public', [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context
      .switchToHttp()
      .getRequest<Request & { actor: Actor }>();
    const access: unknown = request.cookies?.[ACCESS_COOKIE];
    if (typeof access === 'string') {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method))
        this.passwords.assertBrowserRequest(request);
      request.actor = await this.passwords.authenticate(access);
      return true;
    }
    const match = /^Bearer ([^\s]+)$/.exec(request.headers.authorization ?? '');
    if (!match)
      throw new UnauthorizedException('Bearer authentication is required.');
    const identity = await this.identities.verify(match[1]!);
    if (!identity.subject && !identity.developmentUserId)
      throw new UnauthorizedException();
    const user = await this.db.user.findFirst({
      where: {
        active: true,
        ...(identity.subject
          ? { authSubject: identity.subject }
          : { id: identity.developmentUserId }),
      },
      select: { id: true, companyId: true, role: true },
    });
    if (!user)
      throw new UnauthorizedException(
        'User is not provisioned or is inactive.',
      );
    request.actor = user;
    return true;
  }
}
