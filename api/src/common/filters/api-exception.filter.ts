import {
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response, Request } from 'express';
import { DomainError } from '../domain/domain-error.js';
import { Prisma } from '../../generated/prisma/client.js';
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();
    let statusCode = 500;
    let code = 'INTERNAL_ERROR';
    let message: string | string[] = 'An unexpected error occurred.';
    if (error instanceof DomainError) {
      statusCode = error.status;
      code = error.code;
      message = error.message;
    } else if (error instanceof HttpException) {
      statusCode = error.getStatus();
      code =
        (
          {
            400: 'VALIDATION_ERROR',
            401: 'UNAUTHORIZED',
            403: 'FORBIDDEN',
            404: 'NOT_FOUND',
            409: 'CONFLICT',
            429: 'RATE_LIMITED',
          } as Record<number, string>
        )[statusCode] ?? 'HTTP_ERROR';
      const body = error.getResponse();
      message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ??
            error.message);
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        statusCode = 409;
        code = 'CONFLICT';
        message = 'A record with these unique values already exists.';
      }
      if (error.code === 'P2003') {
        statusCode = 409;
        code = 'INVALID_REFERENCE';
        message = 'A referenced record is unavailable or still in use.';
      }
      if (error.code === 'P2025') {
        statusCode = 404;
        code = 'NOT_FOUND';
        message = 'Resource was not found.';
      }
      if (error.code === 'P2034') {
        statusCode = 409;
        code = 'CONCURRENT_CHANGE';
        message = 'The resource changed concurrently. Please retry.';
      }
    }
    if (statusCode >= 500)
      this.logger.error({
        event: 'request.error',
        requestId: response.getHeader('x-request-id'),
        path: request.path,
        errorType: error instanceof Error ? error.name : 'Unknown',
        databaseCode:
          error instanceof Prisma.PrismaClientKnownRequestError
            ? error.code
            : undefined,
      });
    response.status(statusCode).json({
      statusCode,
      code,
      message,
      requestId: response.getHeader('x-request-id'),
    });
  }
}
