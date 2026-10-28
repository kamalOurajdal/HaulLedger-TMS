import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { argon2id, hash, verify } from 'argon2';
import type { CookieOptions, Request, Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { ExpenseCategoryKey } from '../expenses/expenses.enums.js';
import type { Actor } from './actor.js';
import { Role } from './auth.enums.js';
import type { SigninDto, SignupDto } from './password-auth.dto.js';

export const ACCESS_COOKIE = 'hl_access';
export const REFRESH_COOKIE = 'hl_refresh';
const accessLifetime = 15 * 60 * 1000;
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const publicUser = {
  id: true,
  companyId: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  active: true,
} as const;
const passwordOptions = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

@Injectable()
export class PasswordAuthService {
  private dummyHash = hash(randomBytes(32).toString('hex'), passwordOptions);
  constructor(
    @Inject(PrismaService) private db: PrismaService,
    @Inject(ConfigService) private config: ConfigService,
  ) {}
  private enabled() {
    if (this.config.get('AUTH_MODE') !== 'password')
      throw new ForbiddenException('Password sign-in is not enabled.');
  }
  assertBrowserRequest(req: Request) {
    const origin = req.get('origin');
    const allowed = this.config.get<string[]>('CORS_ORIGINS') ?? [];
    if (
      req.get('x-haulledger-request') !== 'web' ||
      (origin && !allowed.includes(origin))
    ) {
      throw new ForbiddenException('The request origin could not be verified.');
    }
    // The custom header forces preflight for cross-origin requests; reject known cross-site fetches too.
    if (!origin && req.get('sec-fetch-site') === 'cross-site')
      throw new ForbiddenException('Cross-site request denied.');
  }
  private options(path: string): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'lax',
      path,
    };
  }
  private cookies(
    res: Response,
    tokens: {
      access: string;
      refresh: string;
      expiresAt: Date;
      rememberMe: boolean;
    },
  ) {
    res.cookie(ACCESS_COOKIE, tokens.access, {
      ...this.options('/api'),
      maxAge: accessLifetime,
    });
    res.cookie(REFRESH_COOKIE, tokens.refresh, {
      ...this.options('/api/v1/auth'),
      ...(tokens.rememberMe ? { expires: tokens.expiresAt } : {}),
    });
    res.setHeader('Cache-Control', 'no-store');
  }
  clearCookies(res: Response) {
    res.clearCookie(ACCESS_COOKIE, this.options('/api'));
    res.clearCookie(REFRESH_COOKIE, this.options('/api/v1/auth'));
    res.setHeader('Cache-Control', 'no-store');
  }
  private async newSession(tx: Transaction, actor: Actor, rememberMe: boolean) {
    const access = token(),
      refresh = token();
    const expiresAt = new Date(Date.now() + (rememberMe ? 30 : 1) * 86400000);
    const session = await tx.authSession.create({
      data: {
        companyId: actor.companyId,
        userId: actor.id,
        accessTokenHash: digest(access),
        accessExpiresAt: new Date(Date.now() + accessLifetime),
        expiresAt,
        rememberMe,
      },
    });
    await tx.authRefreshToken.create({
      data: {
        companyId: actor.companyId,
        sessionId: session.id,
        tokenHash: digest(refresh),
        expiresAt,
      },
    });
    return { access, refresh, expiresAt, rememberMe };
  }
  async signup(d: SignupDto, req: Request, res: Response) {
    this.enabled();
    this.assertBrowserRequest(req);
    const email = d.email.trim().toLowerCase();
    if (
      await this.db.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true },
      })
    )
      throw new ConflictException('An account with this email already exists.');
    const passwordHash = await hash(d.password, passwordOptions);
    const result = await this.db.transaction(async (tx) => {
      const company = await tx.company.create({
        data: { name: d.companyName.trim(), email },
      });
      const user = await tx.user.create({
        data: {
          companyId: company.id,
          firstName: d.firstName.trim(),
          lastName: d.lastName.trim(),
          email,
          loginEmail: email,
          passwordHash,
          role: Role.OWNER,
        },
        select: publicUser,
      });
      await tx.expenseCategory.createMany({
        data: [
          [ExpenseCategoryKey.FUEL, 'Diesel'],
          [ExpenseCategoryKey.DEF, 'DEF'],
          [ExpenseCategoryKey.MAINTENANCE, 'Maintenance'],
          [ExpenseCategoryKey.TOLLS, 'Tolls'],
          [ExpenseCategoryKey.PARKING, 'Parking'],
          [ExpenseCategoryKey.INSURANCE, 'Insurance'],
          [ExpenseCategoryKey.FACTORING, 'Factoring fees'],
          [ExpenseCategoryKey.OTHER, 'Other expenses'],
        ].map(([systemKey, name]) => ({
          companyId: company.id,
          systemKey: systemKey!,
          name: name!,
          isSystem: true,
        })),
      });
      return {
        profile: { user, company },
        tokens: await this.newSession(tx, user, false),
      };
    });
    this.cookies(res, result.tokens);
    return result.profile;
  }
  async signin(d: SigninDto, req: Request, res: Response) {
    this.enabled();
    this.assertBrowserRequest(req);
    const user = await this.db.user.findUnique({
      where: { loginEmail: d.email.trim().toLowerCase() },
    });
    const valid = await verify(
      user?.passwordHash ?? (await this.dummyHash),
      d.password,
    );
    if (!valid || !user?.active || !user.passwordHash)
      throw new UnauthorizedException('The email or password is incorrect.');
    const tokens = await this.db.transaction((tx) =>
      this.newSession(tx, user, d.rememberMe ?? false),
    );
    this.cookies(res, tokens);
    return this.me(user);
  }
  async authenticate(access: string): Promise<Actor> {
    this.enabled();
    const session = await this.db.authSession.findUnique({
      where: { accessTokenHash: digest(access) },
      include: { user: { select: publicUser } },
    });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      session.accessExpiresAt <= new Date() ||
      !session.user.active
    )
      throw new UnauthorizedException('Your session has expired.');
    return {
      id: session.user.id,
      companyId: session.companyId,
      role: session.user.role,
    };
  }
  async me(actor: Actor) {
    const user = await this.db.user.findFirst({
      where: { id: actor.id, companyId: actor.companyId, active: true },
      select: publicUser,
    });
    if (!user) throw new UnauthorizedException();
    const company = await this.db.company.findUniqueOrThrow({
      where: { id: actor.companyId },
    });
    return { user, company };
  }
  async refresh(req: Request, res: Response) {
    this.enabled();
    this.assertBrowserRequest(req);
    const raw: unknown = req.cookies?.[REFRESH_COOKIE];
    if (typeof raw !== 'string')
      throw new UnauthorizedException('Sign in to continue.');
    const rotated = await this.db.transaction(async (tx) => {
      const old = await tx.authRefreshToken.findUnique({
        where: { tokenHash: digest(raw) },
        include: { session: { include: { user: { select: publicUser } } } },
      });
      if (!old) return null;
      const session = old.session;
      if (old.usedAt) {
        await tx.authSession.update({
          where: { id: session.id },
          data: { revokedAt: new Date() },
        });
        return null;
      }
      if (
        old.expiresAt <= new Date() ||
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        !session.user.active
      )
        return null;
      const access = token(),
        refresh = token();
      await tx.authRefreshToken.update({
        where: { id: old.id },
        data: { usedAt: new Date() },
      });
      await tx.authSession.update({
        where: { id: session.id },
        data: {
          accessTokenHash: digest(access),
          accessExpiresAt: new Date(Date.now() + accessLifetime),
        },
      });
      await tx.authRefreshToken.create({
        data: {
          companyId: session.companyId,
          sessionId: session.id,
          tokenHash: digest(refresh),
          expiresAt: session.expiresAt,
        },
      });
      return {
        access,
        refresh,
        expiresAt: session.expiresAt,
        rememberMe: session.rememberMe,
      };
    });
    if (!rotated) {
      this.clearCookies(res);
      throw new UnauthorizedException('Sign in to continue.');
    }
    this.cookies(res, rotated);
    return { refreshed: true };
  }
  async logout(req: Request, res: Response) {
    this.assertBrowserRequest(req);
    const access: unknown = req.cookies?.[ACCESS_COOKIE],
      refresh: unknown = req.cookies?.[REFRESH_COOKIE];
    await this.db.authSession.updateMany({
      where: {
        OR: [
          ...(typeof access === 'string'
            ? [{ accessTokenHash: digest(access) }]
            : []),
          ...(typeof refresh === 'string'
            ? [{ refreshTokens: { some: { tokenHash: digest(refresh) } } }]
            : []),
        ],
      },
      data: { revokedAt: new Date() },
    });
    this.clearCookies(res);
    return { signedOut: true };
  }
}
