import {
  Injectable,
  ValidationPipe,
  type ArgumentMetadata,
} from '@nestjs/common';
/** DTO class fields may exist with undefined values after transformation. Omit them so PATCH preserves omitted fields. */
@Injectable()
export class ApiValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      forbidUnknownValues: true,
    });
  }
  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    const result: unknown = await super.transform(value, metadata);
    const prune = (input: unknown): void => {
      if (!input || typeof input !== 'object' || input instanceof Date) return;
      if (Array.isArray(input)) {
        input.forEach(prune);
        return;
      }
      for (const [key, child] of Object.entries(input)) {
        if (child === undefined) delete (input as Record<string, unknown>)[key];
        else prune(child);
      }
    };
    prune(result);
    return result;
  }
}
