import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
if (process.env.NODE_ENV === 'production')
  throw new Error('Local smoke test is disabled in production');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
try {
  const owner = await db.user.findFirst({
    where: {
      role: 'OWNER',
      active: true,
      company: { name: 'Summit Transport LLC' },
    },
    select: { id: true },
  });
  if (!owner)
    throw new Error('Run prisma:seed before this development smoke test');
  const token = randomBytes(32).toString('hex');
  const port = 33001;
  const server = spawn(process.execPath, ['dist/main.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(port),
      AUTH_MODE: 'development',
      DEV_USER_ID: owner.id,
      DEV_AUTH_TOKEN: token,
      SWAGGER_ENABLED: 'true',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let serverError = '';
  server.stderr?.on('data', (chunk: Buffer) => {
    serverError += chunk.toString();
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
      try {
        const response = await fetch(`${base}/api/v1/health`);
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        /* Server is starting. */
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!ready)
      throw new Error(`Compiled server did not start: ${serverError}`);
    const docs = await fetch(`${base}/api/docs-json`);
    if (!docs.ok) throw new Error('Swagger failed');
    const document = (await docs.json()) as { paths: Record<string, unknown> };
    const results: Record<string, number> = {};
    for (const path of [
      '/loads',
      '/trips',
      '/profitability/overview',
      '/workspace/dashboard',
      '/fuel',
      '/reports/profitability',
      '/companies/current',
    ]) {
      const response = await fetch(`${base}/api/v1${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok)
        throw new Error(`Smoke check failed for ${path}: ${response.status}`);
      results[path] = response.status;
    }
    const denied = await fetch(`${base}/api/v1/loads`);
    if (denied.status !== 401)
      throw new Error('Unauthenticated access was not denied');
    console.log(
      JSON.stringify({
        compiledServer: 'ok',
        swaggerPaths: Object.keys(document.paths).length,
        authenticatedEndpoints: results,
        unauthenticatedStatus: denied.status,
      }),
    );
  } finally {
    server.kill('SIGTERM');
    await once(server, 'exit');
  }
} finally {
  await db.$disconnect();
}
