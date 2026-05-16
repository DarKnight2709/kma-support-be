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
  BatchDeleteSubjectsDto,
  BatchUpdateSubjectDto,
  CreateSubjectDto,
  PaginatedSubjectResponseDto,
  QuerySubjectDto,
  SubjectResponseDto,
} from './subject.dto';
import { SubjectService } from './subject.service';

@ApiTags('Bộ môn')
@Controller('subjects')
export class SubjectController {
  constructor(private readonly subjectService: SubjectService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.CREATE.description })
  @ApiBody({ type: CreateSubjectDto })
  @ApiCreatedResponse({ description: 'Tạo bộ môn thành công', type: SubjectResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thao tác với khoa/phòng ban' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy khoa/phòng ban hoặc trưởng bộ môn' })
  @ApiConflictResponse({ description: 'Mã bộ môn đã tồn tại' })
  @Permissions(PERMISSIONS.SUBJECT.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createSubjectDto: CreateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.create(createSubjectDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách bộ môn thành công', type: PaginatedSubjectResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền xem khoa/phòng ban này' })
  @Permissions(PERMISSIONS.SUBJECT.LIST.value, {
    relations: [
      PERMISSIONS.USER.LIST.value,
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.LIST.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
    ],
  })
  findAll(
    @Query() queryDto: QuerySubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.findAll(queryDto, permission, isAdmin);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.UPDATE.description })
  @ApiBody({ type: BatchUpdateSubjectDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách bộ môn thành công', type: [SubjectResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thao tác với khoa/phòng ban' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy bộ môn hoặc dữ liệu liên kết' })
  @ApiConflictResponse({ description: 'Mã bộ môn đã tồn tại' })
  @Permissions(PERMISSIONS.SUBJECT.UPDATE.value)
  update(
    @Body() body: BatchUpdateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.update(body, permission, isAdmin);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.DELETE.description })
  @ApiBody({ type: BatchDeleteSubjectsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách bộ môn thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiForbiddenResponse({ description: 'Không có quyền thao tác với khoa/phòng ban' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều bộ môn' })
  @ApiConflictResponse({ description: 'Bộ môn đang được liên kết với dữ liệu khác' })
  @Permissions(PERMISSIONS.SUBJECT.DELETE.value)
  @HttpCode(HttpStatus.OK)
  remove(
    @Body() body: BatchDeleteSubjectsDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.remove(body.ids, permission, isAdmin);
  }
}
