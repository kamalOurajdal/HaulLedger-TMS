
import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'getProperty',
  standalone: true,
  pure: true,
})
export class NestedValuePipe implements PipeTransform {
  transform(
    value: unknown,
    path: string,
    fallback: unknown = null
  ): unknown {
    if (!path) return value ?? fallback;

    const result = path.split('.').reduce<unknown>(
      (current, key) => {
        if (current === null || current === undefined) {
          return undefined;
        }

        return (current as Record<string, unknown>)[key];
      },
      value
    );

    return result ?? fallback;
  }
}
