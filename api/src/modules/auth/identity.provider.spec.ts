import { ConfigService } from '@nestjs/config';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { ConfiguredIdentityProvider } from './identity.provider.js';
import { validateEnvironment } from '../../config/environment.js';
describe('authentication configuration', () => {
  it('fails closed when no provider is enabled', async () => {
    const provider = new ConfiguredIdentityProvider(
      new ConfigService({ AUTH_MODE: 'disabled', NODE_ENV: 'development' }),
    );
    await expect(provider.verify('anything')).rejects.toThrow(
      'Authentication is required',
    );
  });
  it('rejects development credentials in production', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'production',
        AUTH_MODE: 'development',
        DATABASE_URL: 'postgresql://localhost/test',
      }),
    ).toThrow('Production requires');
  });
  it('rejects wildcard CORS and short local credentials', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        CORS_ORIGINS: '*',
      }),
    ).toThrow('explicit HTTP');
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://localhost/test',
        AUTH_MODE: 'development',
        DEV_AUTH_TOKEN: 'short',
      }),
    ).toThrow('32-character');
  });
  it('validates JWT signature, issuer, audience, and expiry', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const jwk = {
      ...(await exportJWK(publicKey)),
      kid: 'test-key',
      alg: 'RS256',
      use: 'sig',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ keys: [jwk] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );
    try {
      const provider = new ConfiguredIdentityProvider(
        new ConfigService({
          AUTH_MODE: 'jwks',
          AUTH_JWKS_URL: 'https://identity.example.test/keys',
          AUTH_ISSUER: 'https://identity.example.test/',
          AUTH_AUDIENCE: 'haulledger',
        }),
      );
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setSubject('user-123')
        .setIssuer('https://identity.example.test/')
        .setAudience('haulledger')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
      await expect(provider.verify(token)).resolves.toEqual({
        subject: 'user-123',
      });
      const expired = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setSubject('user-123')
        .setIssuer('https://identity.example.test/')
        .setAudience('haulledger')
        .setIssuedAt(1)
        .setExpirationTime(2)
        .sign(privateKey);
      await expect(provider.verify(expired)).rejects.toThrow(
        'Invalid or expired',
      );
      const foreign = await new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setSubject('user-123')
        .setIssuer('https://identity.example.test/')
        .setAudience('other-api')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
      await expect(provider.verify(foreign)).rejects.toThrow(
        'Invalid or expired',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
