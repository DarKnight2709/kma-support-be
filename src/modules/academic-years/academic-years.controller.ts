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
  AcademicYearDto,
  AcademicYearQueryDto,
  AcademicYearResponseDto,
  BatchDeleteAcademicYearsDto,
  PaginatedAcademicYearResponseDto,
  UpdateAcademicYearDto,
} from './academic-years.dto';
import { AcademicYearsService } from './academic-years.service';

@ApiTags('Năm học')
@Controller('academic-years')
export class AcademicYearsController {
  constructor(private readonly academicYearsService: AcademicYearsService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.CREATE.description })
  @ApiBody({ type: AcademicYearDto })
  @ApiCreatedResponse({ description: 'Tạo năm học thành công', type: AcademicYearResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiConflictResponse({ description: 'Năm học đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.CREATE.value)
  create(@Body() createAcademicYearDto: AcademicYearDto) {
    return this.academicYearsService.create(createAcademicYearDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách năm học thành công', type: PaginatedAcademicYearResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.LIST.value)
  findAll(@Query() queryDto: AcademicYearQueryDto) {
    return this.academicYearsService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.UPDATE.description })
  @ApiBody({ type: UpdateAcademicYearDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách năm học thành công', type: [AcademicYearResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều năm học' })
  @ApiConflictResponse({ description: 'Năm học đã tồn tại' })
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.UPDATE.value)
  update(@Body() body: UpdateAcademicYearDto) {
    return this.academicYearsService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.DELETE.description })
  @ApiBody({ type: BatchDeleteAcademicYearsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách năm học thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều năm học' })
  @ApiConflictResponse({ description: 'Năm học đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.DELETE.value)
  remove(@Body() body: BatchDeleteAcademicYearsDto) {
    return this.academicYearsService.remove(body.ids);
  }
}
