import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { ExpenseAllocationService } from './expense-allocation.service.js';
import {
  AllocateExpenseDto,
  CreateCategoryDto,
  CreateExpenseDto,
  ExpenseQuery,
  ReorderCategoriesDto,
  UpdateCategoryDto,
  UpdateExpenseDto,
} from './expenses.dto.js';
import { ExpensesService } from './expenses.service.js';
@ApiTags('expenses')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('expenses')
export class ExpensesController {
  constructor(
    @Inject(ExpensesService) private readonly service: ExpensesService,
  ) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: ExpenseQuery) {
    return this.service.list(a, q);
  }
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: ExpenseQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateExpenseDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateExpenseDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Post(':id/allocations') allocate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: AllocateExpenseDto,
  ) {
    return this.service.allocate(a, id, d);
  }
  @Patch(':id/allocations') reallocate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: AllocateExpenseDto,
  ) {
    return this.service.allocate(a, id, d);
  }
}
@ApiTags('expense-categories')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('expense-categories')
class ExpenseCategoriesController {
  constructor(
    @Inject(ExpensesService) private readonly service: ExpensesService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.categories(a, q);
  }
  @Post('reorder') reorder(
    @CurrentUser() a: Actor,
    @Body() d: ReorderCategoriesDto,
  ) {
    return this.service.reorderCategories(a, d.categoryIds);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.expenseCategoryDetail(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateCategoryDto) {
    return this.service.createCategory(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateCategoryDto,
  ) {
    return this.service.updateCategory(a, id, d);
  }
  @Delete(':id') disable(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateCategory(a, id, { active: false });
  }
}
@Module({
  imports: [],
  controllers: [ExpensesController, ExpenseCategoriesController],
  providers: [ExpensesService, ExpenseAllocationService],
  exports: [ExpensesService, ExpenseAllocationService],
})
export class ExpensesModule {}
