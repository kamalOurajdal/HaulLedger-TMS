import { Transform } from 'class-transformer';
import { Text } from './fields.js';

/** Required for transitions that preserve and invalidate operational/financial history. */
export class LifecycleReasonDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @Text(true, 2000)
  reason: string;
}
