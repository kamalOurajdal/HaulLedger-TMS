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
import {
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
  /** List Expense records for the authenticated company under accounting permissions; apply validated filters server-side. */
  @Get('') list(@CurrentUser() a: Actor, @Query() q: ExpenseQuery) {
    return this.service.list(a, q);
  }
  /** Return filtered Expense totals within the authenticated company, using the same read rules as the list. */
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: ExpenseQuery) {
    return this.service.stats(a, q);
  }
  /** Return company-scoped Expense detail; cross-company IDs are unavailable. */
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  /** Create a Expense using the validated form DTO. The service atomically validates lifecycle requirements, references, financial dependencies, and audit writes. */
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateExpenseDto) {
    return this.service.create(a, d);
  }
  /** Apply an audited Expense form correction, including editable operational status or associations. The service enforces financial protections and concurrency before committing. */
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateExpenseDto,
  ) {
    return this.service.update(a, id, d);
  }
  /** Remove an unsettled driver adjustment while retaining the original expense and its audit evidence. */
  @Delete(':id/driver-adjustment') removeAdjustment(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.removeAdjustment(a, id);
  }
  /** Delete a Expense only when server-side dependency rules allow it. Protected financial records and audit history are retained. */
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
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
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.removeCategory(a, id);
  }
  @Post(':id/activate') activate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateCategory(a, id, { active: true });
  }
  @Post(':id/deactivate') disable(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateCategory(a, id, { active: false });
  }
}
@Module({
  imports: [],
  controllers: [ExpensesController, ExpenseCategoriesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
