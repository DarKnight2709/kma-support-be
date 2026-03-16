import { Body, Controller, Get, HttpCode, HttpStatus, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { AccountQueryDto, UpdateAccountDto } from './account.dto';
import { AccountService } from './account.service';

@ApiTags('Tài khoản')
@Controller('accounts')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.ACCOUNT.LIST.description })
  @Permissions(PERMISSIONS.ACCOUNT.LIST.value)
  findAll(
    @Query() queryDto: AccountQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.accountService.findAll(queryDto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.ACCOUNT.UPDATE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.ACCOUNT.UPDATE.value)
  update(
    @Param() params: IdDto,
    @Body() updateAccountDto: UpdateAccountDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.accountService.update(params.id, updateAccountDto, permission, isAdmin);
  }
}
