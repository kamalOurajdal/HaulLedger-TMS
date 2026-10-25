import {
  Module,
  Controller,
  Get,
  Post,
  Body,
  Req,
  Res,
  HttpCode,
  Header,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  CurrentUser,
  AreaAccess,
  Public,
} from '../../common/decorators/current-user.js';
import type { Actor } from './actor.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { RoleGuard } from '../../common/guards/role.guard.js';
import {
  IdentityProvider,
  ConfiguredIdentityProvider,
} from './identity.provider.js';
import { PasswordAuthService } from './password-auth.service.js';
import { SignupDto, SigninDto } from './password-auth.dto.js';
@ApiTags('auth')
@AreaAccess('self')
@Controller('auth')
class AuthController {
  constructor(private readonly auth: PasswordAuthService) {}
  @Get('me') @Header('Cache-Control', 'no-store') me(
    @CurrentUser() actor: Actor,
  ) {
    return this.auth.me(actor);
  }
  @Public()
  @Post('signup')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  signup(
    @Body() d: SignupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.signup(d, req, res);
  }
  @Public()
  @Post('signin')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  signin(
    @Body() d: SigninDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.signin(d, req, res);
  }
  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.refresh(req, res);
  }
  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.logout(req, res);
  }
}
@Module({
  controllers: [AuthController],
  providers: [
    PasswordAuthService,
    { provide: IdentityProvider, useClass: ConfiguredIdentityProvider },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RoleGuard },
  ],
  exports: [PasswordAuthService],
})
export class AuthModule {}
