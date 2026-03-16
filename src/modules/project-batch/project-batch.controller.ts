import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from 'src/shared/dto/IdDto';
import { ProjectBatchDto, ProjectBatchQueryDto } from './project-batch.dto';
import { ProjectBatchService } from './project-batch.service';

@ApiTags('Đợt đồ án')
@Controller('project-batches')
export class ProjectBatchController {
  constructor(private readonly projectBatchService: ProjectBatchService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.CREATE.description })
  @Permissions(PERMISSIONS.PROJECT_BATCH.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createDto: ProjectBatchDto) {
    return this.projectBatchService.create(createDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.LIST.description })
  @Permissions(PERMISSIONS.PROJECT_BATCH.LIST.value)
  findAll(@Query() queryDto: ProjectBatchQueryDto) {
    return this.projectBatchService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.UPDATE.description })
  @Permissions(PERMISSIONS.PROJECT_BATCH.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateDto: ProjectBatchDto) {
    return this.projectBatchService.update(params.id, updateDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_BATCH.DELETE.description })
  @Permissions(PERMISSIONS.PROJECT_BATCH.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.projectBatchService.hardRemove(params.id);
  }
}
