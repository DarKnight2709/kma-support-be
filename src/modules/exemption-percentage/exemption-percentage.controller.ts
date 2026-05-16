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
  BatchDeleteExemptionPercentagesDto,
  ExemptionPercentageDto,
  ExemptionPercentageResponseDto,
  PaginatedExemptionPercentageResponseDto,
  QueryExemptionPercentageDto,
  UpdateExemptionPercentageDto,
} from './exemption-percentage.dto';
import { ExemptionPercentageService } from './exemption-percentage.service';

@ApiTags('Phần trăm miễn giảm')
@Controller('exemption-percentages')
export class ExemptionPercentageController {
  constructor(private readonly exemptionPercentageService: ExemptionPercentageService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.CREATE.description })
  @ApiBody({ type: ExemptionPercentageDto })
  @ApiCreatedResponse({ description: 'Tạo phần trăm miễn giảm thành công', type: ExemptionPercentageResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiConflictResponse({ description: 'Phần trăm miễn giảm đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.CREATE.value)
  create(@Body() createExemptionPercentageDto: ExemptionPercentageDto) {
    return this.exemptionPercentageService.create(createExemptionPercentageDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách phần trăm miễn giảm thành công',
    type: PaginatedExemptionPercentageResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.LIST.value)
  findAll(@Query() queryDto: QueryExemptionPercentageDto) {
    return this.exemptionPercentageService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.UPDATE.description })
  @ApiBody({ type: UpdateExemptionPercentageDto })
  @ApiOkResponse({
    description: 'Cập nhật danh sách phần trăm miễn giảm thành công',
    type: [ExemptionPercentageResponseDto],
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều phần trăm miễn giảm' })
  @ApiConflictResponse({ description: 'Phần trăm miễn giảm đã tồn tại' })
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.UPDATE.value)
  update(@Body() body: UpdateExemptionPercentageDto) {
    return this.exemptionPercentageService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.DELETE.description })
  @ApiBody({ type: BatchDeleteExemptionPercentagesDto })
  @ApiOkResponse({
    description: 'Xóa danh sách phần trăm miễn giảm thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều phần trăm miễn giảm' })
  @ApiConflictResponse({ description: 'Phần trăm miễn giảm đang được liên kết với dữ liệu khác' })
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Body() body: BatchDeleteExemptionPercentagesDto) {
    return this.exemptionPercentageService.remove(body.ids);
  }
}
