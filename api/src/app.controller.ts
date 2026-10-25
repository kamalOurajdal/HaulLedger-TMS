import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/current-user.js';
@ApiTags('health')
@Controller('health')
export class AppController {
  @Public() @Get() health() {
    return { status: 'ok', service: 'haulledger-api' };
  }
}
