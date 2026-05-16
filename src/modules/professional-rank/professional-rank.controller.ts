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
import {
  BatchDeleteProfessionalRanksDto,
  PaginatedProfessionalRankResponseDto,
  ProfessionalRankDto,
  ProfessionalRankResponseDto,
  QueryProfessionalRankDto,
  UpdateProfessionalRankDto,
} from './professional-rank.dto';
import { ProfessionalRankService } from './professional-rank.service';

@ApiTags('Hạng chức danh nghề nghiệp')
@Controller('professional-rank')
export class ProfessionalRankController {
  constructor(private readonly professionalRankService: ProfessionalRankService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.CREATE.description })
  @ApiBody({ type: ProfessionalRankDto })
  @ApiCreatedResponse({ description: 'Tạo hạng chức danh nghề nghiệp thành công', type: ProfessionalRankResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiConflictResponse({ description: 'Hạng chức danh nghề nghiệp đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.CREATE.value)
  create(@Body() createProfessionalRankDto: ProfessionalRankDto) {
    return this.professionalRankService.create(createProfessionalRankDto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách hạng chức danh nghề nghiệp thành công',
    type: PaginatedProfessionalRankResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.LIST.value, {
    relations: [
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
    ],
  })
  findAll(@Query() query: QueryProfessionalRankDto) {
    return this.professionalRankService.findAll(query);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.UPDATE.description })
  @ApiBody({ type: UpdateProfessionalRankDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách hạng thành công', type: [ProfessionalRankResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều hạng' })
  @ApiConflictResponse({ description: 'Hạng chức danh nghề nghiệp đã tồn tại' })
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.UPDATE.value)
  update(@Body() body: UpdateProfessionalRankDto) {
    return this.professionalRankService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.DELETE.description })
  @ApiBody({ type: BatchDeleteProfessionalRanksDto })
  @ApiOkResponse({
    description: 'Xóa danh sách hạng thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều hạng' })
  @ApiConflictResponse({ description: 'Hạng chức danh nghề nghiệp đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.DELETE.value)
  remove(@Body() body: BatchDeleteProfessionalRanksDto) {
    return this.professionalRankService.remove(body.ids);
  }
}
