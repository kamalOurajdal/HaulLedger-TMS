import { Observable, catchError, map, of, startWith } from 'rxjs';
export interface RequestState<T> {
  value?: T;
  loading: boolean;
  error: string;
}
/** Presentation only: each caller owns its subscription and response. */
export function requestState<T>(source: Observable<T>): Observable<RequestState<T>> {
  return source.pipe(
    map((value) => ({ value, loading: false, error: '' })),
    catchError((error) => of({ loading: false, error: error.message || 'Unable to load records' })),
    startWith({ loading: true, error: '' }),
  );
}
