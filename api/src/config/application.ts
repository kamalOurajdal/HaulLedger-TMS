import { INestApplication, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { Actor } from '../modules/auth/actor.js';
import { ApiValidationPipe } from '../common/dto/validation.pipe.js';
import { ApiExceptionFilter } from '../common/filters/api-exception.filter.js';
export function configureApplication(app: INestApplication) {
  const config = app.get(ConfigService);
  const logger = new Logger('HTTP');
  app.setGlobalPrefix('api/v1');
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.getOrThrow<string[]>('CORS_ORIGINS'),
    exposedHeaders: ['x-request-id'],
    credentials: true,
  });
  app.use(
    (req: Request & { actor?: Actor }, res: Response, next: NextFunction) => {
      const supplied = req.header('x-request-id');
      const requestId =
        supplied && /^[a-zA-Z0-9_-]{1,80}$/.test(supplied)
          ? supplied
          : randomUUID();
      const started = performance.now();
      res.setHeader('x-request-id', requestId);
      res.on('finish', () =>
        logger.log({
          event: 'request.completed',
          requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - started),
          companyId: req.actor?.companyId,
          userId: req.actor?.id,
        }),
      );
      next();
    },
  );
  app.useGlobalPipes(new ApiValidationPipe());
  app.useGlobalFilters(new ApiExceptionFilter());
  if (config.get<boolean>('SWAGGER_ENABLED')) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('HaulLedger API')
        .setVersion('1.0')
        .setDescription(
          'Tenant-scoped trucking operations. Decimal monetary amounts use strings. List/detail records expose domain-specific lifecycle eligibility. DELETE removes only eligible records; cancel, void, and reverse use explicit POST routes with a required reason. Blocked actions return 409 with code, message, and dependency reasons. Financial reversals are internal ledger corrections, not bank refunds.',
        )
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
  app.enableShutdownHooks();
}
