import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import {
  BatchDeleteSemestersDto,
  PaginatedSemesterResponseDto,
  SemesterDto,
  SemesterQueryDto,
  SemesterResponseDto,
  UpdateSemesterDto,
} from './semester.dto';
import { SemesterService } from './semester.service';

@ApiTags('Kì học')
@Controller('semesters')
export class SemesterController {
  constructor(private readonly semesterService: SemesterService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.CREATE.description })
  @ApiBody({ type: SemesterDto })
  @ApiCreatedResponse({
    description: 'Tạo kì học thành công',
    type: SemesterResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy năm học' })
  @ApiConflictResponse({ description: 'Kì học đã tồn tại trong năm học này' })
  @Permissions(PERMISSIONS.SEMESTER.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createSemesterDto: SemesterDto) {
    return this.semesterService.create(createSemesterDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách kì học thành công',
    type: PaginatedSemesterResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.SEMESTER.LIST.value)
  findAll(@Query() queryDto: SemesterQueryDto) {
    return this.semesterService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.UPDATE.description })
  @ApiBody({ type: UpdateSemesterDto })
  @ApiOkResponse({
    description: 'Cập nhật danh sách kì học thành công',
    type: [SemesterResponseDto],
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy kì học hoặc năm học' })
  @ApiConflictResponse({ description: 'Kì học đã tồn tại trong năm học này' })
  @Permissions(PERMISSIONS.SEMESTER.UPDATE.value)
  update(@Body() body: UpdateSemesterDto) {
    return this.semesterService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.DELETE.description })
  @ApiBody({ type: BatchDeleteSemestersDto })
  @ApiOkResponse({
    description: 'Xóa danh sách kì học thành công',
    schema: {
      type: 'array',
      items: {
        type: 'string',
        format: 'uuid',
      },
      example: ['550e8400-e29b-41d4-a716-446655440000'],
    },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều kì học' })
  @ApiConflictResponse({ description: 'Kì học đang được liên kết với dữ liệu khác' })
  @Permissions(PERMISSIONS.SEMESTER.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Body() body: BatchDeleteSemestersDto) {
    return this.semesterService.remove(body.ids);
  }
}
