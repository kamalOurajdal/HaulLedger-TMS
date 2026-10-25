export function validateEnvironment(env: Record<string, string | undefined>) {
  const mode = String(env.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(mode))
    throw new Error('Invalid NODE_ENV');
  const databaseUrl = String(env.DATABASE_URL ?? '');
  if (!/^postgres(ql)?:\/\//.test(databaseUrl))
    throw new Error('DATABASE_URL must be a PostgreSQL URL');
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('Invalid PORT');
  const authMode = String(env.AUTH_MODE ?? 'password');
  if (!['disabled', 'development', 'jwks', 'password'].includes(authMode))
    throw new Error('Invalid AUTH_MODE');
  if (mode === 'production' && !['jwks', 'password'].includes(authMode))
    throw new Error('Production requires password or JWKS authentication');
  if (
    authMode === 'development' &&
    (String(env.DEV_AUTH_TOKEN ?? '').length < 32 ||
      !/^[0-9a-f-]{36}$/i.test(String(env.DEV_USER_ID ?? '')))
  ) {
    throw new Error(
      'Development auth requires a 32-character DEV_AUTH_TOKEN and DEV_USER_ID UUID',
    );
  }
  if (authMode === 'jwks') {
    for (const key of ['AUTH_ISSUER', 'AUTH_JWKS_URL']) {
      if (!String(env[key] ?? '').startsWith('https://'))
        throw new Error(`${key} must use HTTPS`);
    }
    if (!env.AUTH_AUDIENCE) throw new Error('AUTH_AUDIENCE is required');
  }
  const origins = String(
    env.CORS_ORIGINS ?? 'http://localhost:4200,http://127.0.0.1:4200',
  )
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  if (origins.some((v) => !/^https?:\/\/[^/*]+$/.test(v)))
    throw new Error('CORS_ORIGINS must contain explicit HTTP origins');
  if (mode === 'production' && !origins.length)
    throw new Error('CORS_ORIGINS is required in production');
  return {
    ...env,
    NODE_ENV: mode,
    DATABASE_URL: databaseUrl,
    PORT: port,
    AUTH_MODE: authMode,
    CORS_ORIGINS: origins,
    SWAGGER_ENABLED:
      String(env.SWAGGER_ENABLED ?? mode !== 'production') === 'true',
  };
}
