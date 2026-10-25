import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
export const workspaceResolver: ResolveFn<boolean> = async (route) => {
  const repository = inject(WorkspaceRepository);
  const resource = route.routeConfig?.path?.split('/')[0] ?? '';
  if (route.routeConfig?.path === 'loads/analyze') {
    await repository.route('analyze');
    return true;
  }
  if (resource && resource !== '**')
    await repository.route(resource, route.paramMap.get('id') ?? '');
  return true;
};
