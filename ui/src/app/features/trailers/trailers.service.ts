import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateTrailerInput, Trailer, UpdateTrailerInput } from './trailers.models';

@Injectable({ providedIn: 'root' })
export class TrailersService extends FeatureService<Trailer> {
  constructor() {
    super('trailers');
  }
  create(input: CreateTrailerInput) {
    return this.command<Trailer>('POST', 'trailers', input);
  }
  update(id: string, input: UpdateTrailerInput) {
    return this.command<Trailer>('PATCH', 'trailers/' + id, input);
  }
  addTrailer(input: CreateTrailerInput) {
    return this.create(input);
  }
  saveTrailer(id: string, input: UpdateTrailerInput) {
    return this.update(id, input);
  }
}
