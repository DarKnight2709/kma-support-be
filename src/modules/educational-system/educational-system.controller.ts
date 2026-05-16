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
  BatchDeleteEducationalSystemsDto,
  CreateEducationalSystemDto,
  EducationalSystemResponseDto,
  PaginatedEducationalSystemResponseDto,
  QueryEducationalSystemDto,
  UpdateEducationalSystemDto,
} from './educational-system.dto';
import { EducationalSystemService } from './educational-system.service';

@ApiTags('Hệ đào tạo')
@Controller('educational-systems')
export class EducationalSystemController {
  constructor(private readonly educationalSystemService: EducationalSystemService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.CREATE.description })
  @ApiBody({ type: CreateEducationalSystemDto })
  @ApiCreatedResponse({ description: 'Tạo hệ đào tạo thành công', type: EducationalSystemResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiConflictResponse({ description: 'Hệ đào tạo đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.CREATE.value)
  create(@Body() createEducationalSystemDto: CreateEducationalSystemDto) {
    return this.educationalSystemService.create(createEducationalSystemDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách hệ đào tạo thành công', type: PaginatedEducationalSystemResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.LIST.value)
  findAll(@Query() queryDto: QueryEducationalSystemDto) {
    return this.educationalSystemService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.UPDATE.description })
  @ApiBody({ type: UpdateEducationalSystemDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách hệ đào tạo thành công', type: [EducationalSystemResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều hệ đào tạo' })
  @ApiConflictResponse({ description: 'Hệ đào tạo đã tồn tại' })
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.UPDATE.value)
  update(@Body() body: UpdateEducationalSystemDto) {
    return this.educationalSystemService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.DELETE.description })
  @ApiBody({ type: BatchDeleteEducationalSystemsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách hệ đào tạo thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều hệ đào tạo' })
  @ApiConflictResponse({ description: 'Hệ đào tạo đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.DELETE.value)
  hardRemove(@Body() body: BatchDeleteEducationalSystemsDto) {
    return this.educationalSystemService.remove(body.ids);
  }
}
