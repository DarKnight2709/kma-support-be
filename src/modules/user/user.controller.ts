import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { CreateUserDto, PreviewUserCodeDto, QueryUserDto, UpdateUserDto } from './user.dto';
import { UserService } from './user.service';

@ApiTags('Nhân viên')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.USER.CREATE.description })
  @Permissions(PERMISSIONS.USER.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.USER.LIST.description })
  @Permissions(PERMISSIONS.USER.LIST.value)
  findAll(
    @Query() queryDto: QueryUserDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.userService.findAll(queryDto, permission, isAdmin);
  }

  @Get('preview-user-code')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.USER.PREVIEW_USER_CODE.description })
  @Permissions(PERMISSIONS.USER.PREVIEW_USER_CODE.value)
  previewUserCode(@Query() queryDto: PreviewUserCodeDto) {
    return this.userService.generateUserCode(queryDto.facultyDepartmentId);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.USER.DETAIL.description })
  @Permissions(PERMISSIONS.USER.DETAIL.value)
  findOne(@Param() params: IdDto, @CurrentPermission() permission: CurrentPermissionType, @IsAdmin() isAdmin: boolean) {
    return this.userService.findOne(params.id, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.USER.UPDATE.description })
  @Permissions(PERMISSIONS.USER.UPDATE.value)
  update(
    @Param() params: IdDto,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.userService.update(params.id, updateUserDto, permission, isAdmin);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.USER.DELETE.description })
  @Permissions(PERMISSIONS.USER.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(
    @Param() params: IdDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.userService.hardRemove(params.id, permission, isAdmin);
  }
}
