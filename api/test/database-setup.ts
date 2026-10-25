import 'reflect-metadata';
import 'dotenv/config';
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test'))
  throw new Error(
    'Set TEST_DATABASE_URL to a dedicated PostgreSQL database whose name ends in _test.',
  );
process.env.DATABASE_URL = url;
process.env.NODE_ENV = 'test';
process.env.AUTH_MODE = 'disabled';
process.env.SWAGGER_ENABLED = 'true';
process.env.CORS_ORIGINS = 'http://localhost:4200';
