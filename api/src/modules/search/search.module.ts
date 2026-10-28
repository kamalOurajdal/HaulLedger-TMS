import { Controller, Get, Inject, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { SearchService } from './search.service.js';
@ApiTags('search')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('search')
export class SearchController {
  constructor(@Inject(SearchService) private readonly service: SearchService) {}
  @Get() search(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.search(a, q);
  }
}
@Module({ controllers: [SearchController], providers: [SearchService] })
export class SearchModule {}
