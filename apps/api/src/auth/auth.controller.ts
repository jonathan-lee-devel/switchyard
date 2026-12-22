import { Body, Controller, Get, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { CurrentUser, Public, SignInService } from '@nestjs/authentication';
import type { SignInDto, UserDto } from '@jdevel/switchyard-common';
import { Throttle } from '@nestjs/throttler';
import { SIGN_IN_RATE_LIMIT } from '../rate-limits.js';
import { signInSchema } from './auth.schemas.js';
import { UsersService } from './users.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersService,
    private readonly signInService: SignInService,
  ) {}

  /**
   * `POST /api/auth/sign-in`: checks the password and sets the session cookie. The
   * package refuses a sign-in posted from another site's page with a 403, and a
   * client past its few tries a minute gets a 429 (`SIGN_IN_RATE_LIMIT`).
   */
  @Public()
  @Throttle({ default: SIGN_IN_RATE_LIMIT })
  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body({ schema: signInSchema }) body: SignInDto): Promise<UserDto> {
    const user = await this.users.verify(body.email, body.password);
    if (!user) {
      throw new UnauthorizedException('Wrong email or password.');
    }
    await this.signInService.signIn(user.id, { method: 'password' });
    return user;
  }

  /** `POST /api/auth/sign-out`: ends this browser's session, if it has one, and clears the cookie. */
  @Public()
  @Post('sign-out')
  @HttpCode(204)
  async signOut(): Promise<void> {
    await this.signInService.signOut();
  }

  /** `GET /api/auth/me`: who is signed in, or 401. The admin portal asks on load. */
  @Get('me')
  me(@CurrentUser() user: UserDto): UserDto {
    return user;
  }
}
