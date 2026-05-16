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
  BatchDeleteProjectBatchesDto,
  PaginatedProjectBatchResponseDto,
  ProjectBatchDto,
  ProjectBatchQueryDto,
  ProjectBatchResponseDto,
  UpdateProjectBatchDto,
} from './project-batch.dto';
import { ProjectBatchService } from './project-batch.service';

@ApiTags('Đợt đồ án')
@Controller('project-batches')
export class ProjectBatchController {
  constructor(private readonly projectBatchService: ProjectBatchService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.CREATE.description })
  @ApiBody({ type: ProjectBatchDto })
  @ApiCreatedResponse({ description: 'Tạo đợt đồ án thành công', type: ProjectBatchResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy năm học' })
  @ApiConflictResponse({ description: 'Đợt đồ án đã tồn tại trong năm học này' })
  @Permissions(PERMISSIONS.PROJECT_BATCH.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createDto: ProjectBatchDto) {
    return this.projectBatchService.create(createDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách đợt đồ án thành công', type: PaginatedProjectBatchResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.PROJECT_BATCH.LIST.value)
  findAll(@Query() queryDto: ProjectBatchQueryDto) {
    return this.projectBatchService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.UPDATE.description })
  @ApiBody({ type: UpdateProjectBatchDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách đợt đồ án thành công', type: [ProjectBatchResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy đợt đồ án hoặc năm học' })
  @ApiConflictResponse({ description: 'Đợt đồ án đã tồn tại trong năm học này' })
  @Permissions(PERMISSIONS.PROJECT_BATCH.UPDATE.value)
  update(@Body() body: UpdateProjectBatchDto) {
    return this.projectBatchService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.DELETE.description })
  @ApiBody({ type: BatchDeleteProjectBatchesDto })
  @ApiOkResponse({
    description: 'Xóa danh sách đợt đồ án thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều đợt đồ án' })
  @ApiConflictResponse({ description: 'Đợt đồ án đang được liên kết với dữ liệu khác' })
  @Permissions(PERMISSIONS.PROJECT_BATCH.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Body() body: BatchDeleteProjectBatchesDto) {
    return this.projectBatchService.remove(body.ids);
  }
}
