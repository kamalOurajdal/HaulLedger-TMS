import { inject, Injector } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { ActiveResource } from '../../data-access/http/active-resource';
import { featureService } from '../../data-access/http/feature-registry';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
export const workspaceResolver: ResolveFn<boolean> = async (route) => {
  const injector = inject(Injector);
  const active = inject(ActiveResource);
  const resource = route.routeConfig?.path?.split('/')[0] ?? '';
  const feature = featureService(injector, resource);
  const repository = feature?.repository ?? inject(WorkspaceRepository);
  active.current.set(repository);
  if (route.routeConfig?.path === 'loads/analyze') await repository.route('analyze');
  else if (resource && resource !== '**')
    await repository.route(resource, route.paramMap.get('id') ?? '');
  return true;
};
