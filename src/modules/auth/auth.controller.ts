import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser, CurrentUserType } from 'src/shared/decorators/current-user.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import {
  ChangePasswordDto,
  LoginDto,
  LoginResponseDto,
  LogoutResponseDto,
  RefreshTokenDto,
  RefreshTokenResponseDto,
  UpdatePersonalInfoDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { PERMISSIONS } from 'src/shared/constants/permissions';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập',
    description: 'Đăng nhập với username và password',
  })
  async login(@Body() loginDto: LoginDto, @Req() request: Request): Promise<LoginResponseDto> {
    const ipAddress = request.ip;
    const userAgent = request.get('user-agent');

    return this.authService.login(loginDto, ipAddress, userAgent);
  }

  @Post('switch-user/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Switch user from admin',
    description: 'Chỉ dành cho admin, cho phép chuyển sang user khác',
  })
  @Permissions(PERMISSIONS.ACCOUNT.SWITCH_USER.value)
  async loginSwitchUser(
    @Param('userId') userId: string,
    @Req() request: Request,
    @IsAdmin() isAdmin: boolean,
  ): Promise<LoginResponseDto> {
    const ipAddress = request.ip;
    const userAgent = request.get('user-agent');

    return this.authService.loginSwitchUser(userId, isAdmin, ipAddress, userAgent);
  }

  @Post('refresh-token')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Làm mới cặp access token và refresh token',
    description: 'Sử dụng refresh token để lấy cặp access token và refresh token mới',
  })
  async refreshToken(
    @Body() refreshTokenDto: RefreshTokenDto,
    @Req() request: Request,
  ): Promise<RefreshTokenResponseDto> {
    const ipAddress = request.ip;
    const userAgent = request.get('user-agent');

    return this.authService.refreshToken(refreshTokenDto, ipAddress, userAgent);
  }

  @Post('logout')
  @SkipPermission()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng xuất',
    description: 'Thu hồi refresh token hiện tại',
  })
  async logout(@Body() refreshTokenDto: RefreshTokenDto): Promise<LogoutResponseDto> {
    return this.authService.logout(refreshTokenDto.refreshToken);
  }

  @Get('me')
  @SkipPermission()
  @ApiOperation({
    summary: 'Lấy thông tin user hiện tại',
    description: 'Lấy thông tin user từ access token',
  })
  async getCurrentUser(@CurrentUser() user: CurrentUserType) {
    return await this.authService.getMe(user);
  }

  @Put('profile')
  @SkipPermission()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cập nhật thông tin cá nhân',
    description:
      'Cập nhật thông tin cá nhân: tên nhân viên, ngày sinh, học hàm/học vị, chức vụ, phần trăm miễn giảm, hệ số lương, mức lương',
  })
  async updatePersonalInfo(@CurrentUser() user: CurrentUserType, @Body() updateDto: UpdatePersonalInfoDto) {
    return await this.authService.updatePersonalInfo(user.id, updateDto);
  }

  @Post('change-password')
  @SkipPermission()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đổi mật khẩu',
    description: 'Đổi mật khẩu. Sau khi đổi mật khẩu thành công, tất cả refresh token sẽ bị xóa.',
  })
  async changePassword(@CurrentUser() user: CurrentUserType, @Body() changePasswordDto: ChangePasswordDto) {
    return await this.authService.changePassword(user.id, changePasswordDto);
  }
}
