import { ErrorCode } from '../domain/error-code.js';
import { PrismaErrorCode } from '../../database/prisma-error-code.js';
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
    let code = ErrorCode.INTERNAL_ERROR;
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
            400: ErrorCode.VALIDATION_ERROR,
            401: ErrorCode.UNAUTHORIZED,
            403: ErrorCode.FORBIDDEN,
            404: ErrorCode.NOT_FOUND,
            409: ErrorCode.CONFLICT,
            429: ErrorCode.RATE_LIMITED,
          } as Record<number, ErrorCode>
        )[statusCode] ?? ErrorCode.HTTP_ERROR;
      const body = error.getResponse();
      message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ??
            error.message);
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === PrismaErrorCode.UNIQUE_CONSTRAINT) {
        statusCode = 409;
        code = ErrorCode.CONFLICT;
        message = 'A record with these unique values already exists.';
      }
      if (error.code === PrismaErrorCode.FOREIGN_KEY_CONSTRAINT) {
        statusCode = 409;
        code = ErrorCode.INVALID_REFERENCE;
        message = 'A referenced record is unavailable or still in use.';
      }
      if (error.code === PrismaErrorCode.RECORD_NOT_FOUND) {
        statusCode = 404;
        code = ErrorCode.NOT_FOUND;
        message = 'Resource was not found.';
      }
      if (error.code === PrismaErrorCode.TRANSACTION_CONFLICT) {
        statusCode = 409;
        code = ErrorCode.CONCURRENT_CHANGE;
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
      ...(error instanceof DomainError && error.reasons
        ? { reasons: error.reasons }
        : {}),
      requestId: response.getHeader('x-request-id'),
    });
  }
}
