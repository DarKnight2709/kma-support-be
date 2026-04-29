import { Injectable } from '@nestjs/common';
import { Response } from 'express';
import { ConfigService } from './config.service';

export const COOKIE_ACCESS_TOKEN = 'access_token';
export const COOKIE_REFRESH_TOKEN = 'refresh_token';

@Injectable()
export class CookieAuthService {
  constructor(private readonly configService: ConfigService) {}

  setCookies(response: Response, accessToken: string, refreshToken: string): void {
    const isProduction = this.configService.isProduction;
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: (isProduction ? 'strict' : 'lax') as 'strict' | 'lax',
      path: '/',
    };

    response.cookie(COOKIE_ACCESS_TOKEN, accessToken, {
      ...cookieOptions,
      maxAge: this.configService.get('ACCESS_TOKEN_EXPIRES_IN') * 1000,
    });

    response.cookie(COOKIE_REFRESH_TOKEN, refreshToken, {
      ...cookieOptions,
      maxAge: this.configService.get('REFRESH_TOKEN_EXPIRES_IN') * 1000,
    });
  }

  clearCookies(response: Response): void {
    response.clearCookie(COOKIE_ACCESS_TOKEN, { path: '/' });
    response.clearCookie(COOKIE_REFRESH_TOKEN, { path: '/' });
  }
}
