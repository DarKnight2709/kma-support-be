import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import {
  CurrentUser,
  CurrentUserType,
} from 'src/shared/decorators/current-user.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import {
  CreateRoleDto,
  GetRolesQueryDto,
  RoleParamDto,
  UpdateRoleDto,
} from './role.dto';
import { RoleService } from './role.service';

@ApiTags('Vai trò')
@Controller('roles')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo mới vai trò' })
  async create(
    @Body() createRoleDto: CreateRoleDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
    @CurrentUser() user: CurrentUserType,
  ) {
    return await this.roleService.create(
      createRoleDto,
      permission,
      isAdmin,
      user,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Lấy tất cả vai trò với phân trang và lọc' })
  async findAll(
    @Query() queryDto: GetRolesQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.roleService.findAll(queryDto, permission, isAdmin);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy vai trò theo ID' })
  async findOne(
    @Param() params: RoleParamDto,
    @CurrentUser() user: CurrentUserType,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.roleService.findOne(params.id, user, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật vai trò' })
  async update(
    @Param() params: RoleParamDto,
    @Body() updateRoleDto: UpdateRoleDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
    @CurrentUser() user: CurrentUserType,
  ) {
    return await this.roleService.update(
      params.id,
      updateRoleDto,
      permission,
      isAdmin,
      user,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa vai trò' })
  async remove(
    @Param() params: RoleParamDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
    @CurrentUser() user: CurrentUserType,
  ) {
    return await this.roleService.remove(params.id, user, permission, isAdmin);
  }
}
