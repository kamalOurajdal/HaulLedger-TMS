import { Injectable, Inject, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { timingSafeEqual } from 'node:crypto';
export abstract class IdentityProvider {
  abstract verify(
    token: string,
  ): Promise<{ subject?: string; developmentUserId?: string }>;
}
@Injectable()
export class ConfiguredIdentityProvider extends IdentityProvider {
  private readonly keys?: ReturnType<typeof createRemoteJWKSet>;
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {
    super();
    if (config.get('AUTH_MODE') === 'jwks')
      this.keys = createRemoteJWKSet(
        new URL(config.getOrThrow<string>('AUTH_JWKS_URL')),
      );
  }
  async verify(token: string) {
    if (this.keys) {
      try {
        const { payload } = await jwtVerify(token, this.keys, {
          issuer: this.config.getOrThrow<string>('AUTH_ISSUER'),
          audience: this.config.getOrThrow<string>('AUTH_AUDIENCE'),
          algorithms: ['RS256', 'ES256'],
          requiredClaims: ['sub', 'exp', 'iat'],
        });
        if (!payload.sub) throw new UnauthorizedException();
        return { subject: payload.sub };
      } catch {
        throw new UnauthorizedException('Invalid or expired access token.');
      }
    }
    if (
      this.config.get('AUTH_MODE') === 'development' &&
      this.config.get('NODE_ENV') !== 'production'
    ) {
      const expected = Buffer.from(
        this.config.getOrThrow<string>('DEV_AUTH_TOKEN'),
      );
      const actual = Buffer.from(token);
      if (
        expected.length === actual.length &&
        timingSafeEqual(expected, actual)
      )
        return {
          developmentUserId: this.config.getOrThrow<string>('DEV_USER_ID'),
        };
    }
    throw new UnauthorizedException('Authentication is required.');
  }
}
