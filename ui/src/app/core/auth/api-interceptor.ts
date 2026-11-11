import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiClient } from '../../data-access/http/api-client';
import { AuthStore } from './auth-store';
const RETRIED = new HttpContextToken(() => false);
@Injectable({ providedIn: 'root' })
class RefreshCoordinator {
  private api = inject(ApiClient);
  private pending?: Observable<unknown>;
  refresh() {
    return (this.pending ??= this.api.post('auth/refresh', {}).pipe(
      finalize(() => (this.pending = undefined)),
      shareReplay({ bufferSize: 1, refCount: false }),
    ));
  }
}
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(environment.apiBaseUrl + '/')) return next(request);
  const refresh = inject(RefreshCoordinator),
    auth = inject(AuthStore),
    router = inject(Router);
  const req = request.clone({
    withCredentials: true,
    setHeaders: { 'X-HaulLedger-Request': 'web', 'X-Request-Id': crypto.randomUUID() },
  });
  const mapError = (error: HttpErrorResponse) => {
    const messages = error.error?.message;
    const message =
      error.status === 0
        ? 'Unable to reach HaulLedger. Check your connection and try again.'
        : Array.isArray(messages)
          ? messages.join(' ')
          : typeof messages === 'string'
            ? messages
            : (error.error?.error?.message ??
              'The request could not be completed. Please try later.');
    return throwError(() =>
      Object.assign(new Error(message), {
        status: error.status,
        fields: error.error?.details,
        code: error.error?.code,
        reasons: error.error?.reasons,
        requestId: error.headers?.get('x-request-id'),
      }),
    );
  };
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const authCommand = /\/auth\/(signin|signup|refresh|logout)$/.test(req.url);
      if (error.status !== 401 || authCommand || req.context.get(RETRIED)) return mapError(error);
      return refresh.refresh().pipe(
        catchError((refreshError) => {
          if (refreshError.status === 401) {
            auth.clear();
            if (!req.url.endsWith('/auth/me'))
              void router.navigate(['/signin'], { queryParams: { returnUrl: router.url } });
          }
          return throwError(() => refreshError);
        }),
        switchMap(() =>
          next(req.clone({ context: req.context.set(RETRIED, true) })).pipe(catchError(mapError)),
        ),
      );
    }),
  );
};
