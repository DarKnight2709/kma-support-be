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
  AcademicCredentialDto,
  AcademicCredentialQueryDto,
  AcademicCredentialResponseDto,
  BatchDeleteAcademicCredentialsDto,
  PaginatedAcademicCredentialResponseDto,
  UpdateAcademicCredentialDto,
} from './academic-credential.dto';
import { AcademicCredentialService } from './academic-credential.service';

@ApiTags('Học hàm/học vị')
@Controller('academic-credentials')
export class AcademicCredentialController {
  constructor(private readonly academicCredentialService: AcademicCredentialService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.CREATE.description })
  @ApiBody({ type: AcademicCredentialDto })
  @ApiCreatedResponse({ description: 'Tạo học hàm/học vị thành công', type: AcademicCredentialResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiConflictResponse({ description: 'Học hàm/học vị đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.CREATE.value)
  create(@Body() body: AcademicCredentialDto) {
    return this.academicCredentialService.create(body);
  }

  @Get()
  @SkipPermission()
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.LIST.value, {
    relations: [
      PERMISSIONS.USER.LIST.value,
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.LIST.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
    ],
  })
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách học hàm/học vị thành công',
    type: PaginatedAcademicCredentialResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  findAll(@Query() queryDto: AcademicCredentialQueryDto) {
    return this.academicCredentialService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.UPDATE.description })
  @ApiBody({ type: UpdateAcademicCredentialDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách học hàm/học vị thành công', type: [AcademicCredentialResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều học hàm/học vị' })
  @ApiConflictResponse({ description: 'Học hàm/học vị đã tồn tại' })
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.UPDATE.value)
  update(@Body() body: UpdateAcademicCredentialDto) {
    return this.academicCredentialService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.DELETE.description })
  @ApiBody({ type: BatchDeleteAcademicCredentialsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách học hàm/học vị thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều học hàm/học vị' })
  @ApiConflictResponse({ description: 'Học hàm/học vị đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.DELETE.value)
  hardRemove(@Body() body: BatchDeleteAcademicCredentialsDto) {
    return this.academicCredentialService.remove(body.ids);
  }
}
