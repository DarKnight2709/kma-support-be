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
import {
  BatchDeleteCoursesDto,
  CourseDto,
  CourseResponseDto,
  PaginatedCourseResponseDto,
  QueryCourseDto,
  UpdateCourseDto,
} from './course.dto';
import { CourseService } from './course.service';

@ApiTags('Học phần')
@Controller('courses')
export class CourseController {
  constructor(private readonly courseService: CourseService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.COURSE.CREATE.description })
  @ApiBody({ type: CourseDto })
  @ApiCreatedResponse({ description: 'Tạo học phần thành công', type: CourseResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thao tác với khoa/phòng ban' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy dữ liệu liên kết' })
  @ApiConflictResponse({ description: 'Học phần đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.COURSE.CREATE.value)
  create(
    @Body() createCourseDto: CourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.create(createCourseDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.COURSE.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách học phần thành công', type: PaginatedCourseResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền xem khoa/phòng ban này' })
  @Permissions(PERMISSIONS.COURSE.LIST.value, {
    relations: [PERMISSIONS.TIMETABLE.LIST.value],
  })
  findAll(
    @Query() queryDto: QueryCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.findAll(queryDto, permission, isAdmin);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.COURSE.UPDATE.description })
  @ApiBody({ type: UpdateCourseDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách học phần thành công', type: [CourseResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thao tác với khoa/phòng ban' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy học phần hoặc dữ liệu liên kết' })
  @ApiConflictResponse({ description: 'Học phần đã tồn tại' })
  @Permissions(PERMISSIONS.COURSE.UPDATE.value)
  update(
    @Body() body: UpdateCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.update(body, permission, isAdmin);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.COURSE.DELETE.description })
  @ApiBody({ type: BatchDeleteCoursesDto })
  @ApiOkResponse({
    description: 'Xóa danh sách học phần thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thao tác với khoa/phòng ban' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều học phần' })
  @ApiConflictResponse({ description: 'Học phần đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.COURSE.DELETE.value)
  hardRemove(
    @Body() body: BatchDeleteCoursesDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.remove(body.ids, permission, isAdmin);
  }
}
