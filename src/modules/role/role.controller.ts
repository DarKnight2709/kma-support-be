import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { CurrentUser, CurrentUserType } from 'src/shared/decorators/current-user.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { CreateRoleDto, GetRolesQueryDto, UpdateRoleDto } from './role.dto';
import { RoleService } from './role.service';

@ApiTags('Vai trò')
@Controller('roles')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.ROLE.CREATE.description })
  @Permissions(PERMISSIONS.ROLE.CREATE.value)
  async create(
    @Body() createRoleDto: CreateRoleDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
    @CurrentUser() user: CurrentUserType,
  ) {
    return await this.roleService.create(createRoleDto, permission, isAdmin, user);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.ROLE.LIST.description })
  @Permissions(PERMISSIONS.ROLE.LIST.value, {
    relations: [PERMISSIONS.USER.CREATE.value, PERMISSIONS.USER.UPDATE.value],
  })
  async findAll(
    @Query() queryDto: GetRolesQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.roleService.findAll(queryDto, permission, isAdmin);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.ROLE.DETAIL.description })
  @Permissions(PERMISSIONS.ROLE.DETAIL.value)
  async findOne(
    @Param() params: IdDto,
    @CurrentUser() user: CurrentUserType,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.roleService.findOne(params.id, user, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.ROLE.UPDATE.description })
  @Permissions(PERMISSIONS.ROLE.UPDATE.value)
  async update(
    @Param() params: IdDto,
    @Body() updateRoleDto: UpdateRoleDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
    @CurrentUser() user: CurrentUserType,
  ) {
    return await this.roleService.update(params.id, updateRoleDto, permission, isAdmin, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.ROLE.DELETE.description })
  @Permissions(PERMISSIONS.ROLE.DELETE.value)
  async remove(
    @Param() params: IdDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
    @CurrentUser() user: CurrentUserType,
  ) {
    return await this.roleService.remove(params.id, user, permission, isAdmin);
  }
}
