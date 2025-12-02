import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import {
  AccountParamDto,
  QueryAccountDto,
  UpdateAccountDto,
} from './account.dto';
import { AccountService } from './account.service';

@ApiTags('Tài khoản')
@Controller('accounts')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách tài khoản' })
  findAll(
    @Query() queryDto: QueryAccountDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.accountService.findAll(queryDto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật tài khoản' })
  @HttpCode(HttpStatus.OK)
  update(
    @Param() params: AccountParamDto,
    @Body() updateAccountDto: UpdateAccountDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.accountService.update(
      params.id,
      updateAccountDto,
      permission,
      isAdmin,
    );
  }
}
