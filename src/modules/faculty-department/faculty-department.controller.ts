import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import {
  BatchDeleteFacultyDepartmentsDto,
  FacultyDepartmentDto,
  FacultyDepartmentResponseDto,
  PaginatedFacultyDepartmentResponseDto,
  QueryFacultyDepartmentDto,
  UpdateFacultyDepartmentDto,
} from './faculty-department.dto';
import { FacultyDepartmentService } from './faculty-department.service';

@ApiTags('Khoa/Phòng ban')
@Controller('faculty-departments')
export class FacultyDepartmentController {
  constructor(private readonly facultyDepartmentService: FacultyDepartmentService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.CREATE.description })
  @ApiBody({ type: FacultyDepartmentDto })
  @ApiCreatedResponse({ description: 'Tạo khoa/phòng ban thành công', type: FacultyDepartmentResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thực hiện hành động này' })
  @ApiConflictResponse({ description: 'Mã khoa/phòng ban đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.CREATE.value)
  create(@Body() createFacultyDepartmentDto: FacultyDepartmentDto, @IsAdmin() isAdmin: boolean) {
    return this.facultyDepartmentService.create(createFacultyDepartmentDto, isAdmin);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách khoa/phòng ban thành công',
    type: PaginatedFacultyDepartmentResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.LIST.value)
  findAll(@Query() queryDto: QueryFacultyDepartmentDto) {
    return this.facultyDepartmentService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.UPDATE.description })
  @ApiBody({ type: UpdateFacultyDepartmentDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách khoa/phòng ban thành công', type: [FacultyDepartmentResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thực hiện hành động này' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều khoa/phòng ban' })
  @ApiConflictResponse({ description: 'Mã khoa/phòng ban đã tồn tại' })
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.UPDATE.value)
  update(
    @Body() body: UpdateFacultyDepartmentDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.facultyDepartmentService.update(body, permission, isAdmin);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.DELETE.description })
  @ApiBody({ type: BatchDeleteFacultyDepartmentsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách khoa/phòng ban thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thực hiện hành động này' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều khoa/phòng ban' })
  @ApiConflictResponse({ description: 'Khoa/phòng ban đang được liên kết với dữ liệu khác' })
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.DELETE.value)
  @HttpCode(HttpStatus.OK)
  remove(
    @Body() body: BatchDeleteFacultyDepartmentsDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.facultyDepartmentService.remove(body.ids, permission, isAdmin);
  }
}
