// import { Body, Controller, Get, Param, Put } from '@nestjs/common';
// import { ApiOperation, ApiTags } from '@nestjs/swagger';
// import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
// import { CurrentUser, CurrentUserType } from 'src/shared/decorators/current-user.decorator';
// import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
// import { GetPermissionsByModuleDto, UpdatePermissionDto } from './permission.dto';
// import { PermissionService } from './permission.service';
// import { IdDto } from '../../shared/dto/IdDto';

// @ApiTags('Quyền hạn')
// @Controller('permissions')
// export class PermissionController {
//   constructor(private readonly permissionService: PermissionService) {}

//   @Get('modules')
//   @ApiOperation({ summary: 'Lấy danh sách các module (không phân trang)' })
//   async getModules(
//     @CurrentUser() user: CurrentUserType,
//     @CurrentPermission() permission: CurrentPermissionType,
//     @IsAdmin() isAdmin: boolean,
//   ) {
//     return await this.permissionService.getModules(user, permission, isAdmin);
//   }

//   @Get('module/:module')
//   @ApiOperation({
//     summary: 'Lấy danh sách quyền hạn theo module (không phân trang)',
//   })
//   async getPermissionsByModule(
//     @Param() params: GetPermissionsByModuleDto,
//     @CurrentUser() user: CurrentUserType,
//     @CurrentPermission() permission: CurrentPermissionType,
//     @IsAdmin() isAdmin: boolean,
//   ) {
//     return await this.permissionService.getPermissionsByModule(params.module, user, permission, isAdmin);
//   }

//   @Put(':id')
//   @ApiOperation({ summary: 'Cập nhật tên và mô tả quyền hạn' })
//   async update(@Param() params: IdDto, @Body() updatePermissionDto: UpdatePermissionDto) {
//     return await this.permissionService.update(params.id, updatePermissionDto);
//   }
// }
