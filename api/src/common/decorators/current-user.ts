import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Actor } from '../../modules/auth/actor.js';
export const CurrentUser = createParamDecorator(
  (_value: unknown, context: ExecutionContext): Actor =>
    context.switchToHttp().getRequest<{ actor: Actor }>().actor,
);
export const Public = () => SetMetadata('public', true);
export type Area =
  'self' | 'admin' | 'dispatch' | 'accounting' | 'documents' | 'reports';
export const AreaAccess = (area: Area) => SetMetadata('area', area);
