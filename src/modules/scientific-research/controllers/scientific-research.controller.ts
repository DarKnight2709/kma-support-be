import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import {
  CreateScientificResearchDto,
  GetStatsScientificResearchDto,
  QueryScientificResearchDto,
  UpdateScientificResearchDto,
} from '../dto/scientific-research.dto';
import { ScientificResearchStatsService } from '../scientific-research-stats.service';
import { ScientificResearchService } from '../services/scientific-research.service';

@ApiTags('Nghiên cứu khoa học')
@Controller('scientific-researches')
export class ScientificResearchController {
  constructor(
    private readonly researchService: ScientificResearchService,
    private readonly statsService: ScientificResearchStatsService,
  ) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.CREATE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.CREATE.value)
  @ApiBody({ type: CreateScientificResearchDto })
  create(@Body() dto: CreateScientificResearchDto): Promise<ScientificResearchEntity> {
    return this.researchService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.LIST.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.LIST.value)
  @ApiQuery({ type: QueryScientificResearchDto })
  findAll(@Query() query: QueryScientificResearchDto) {
    return this.researchService.findAll(query);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateNotesDto })
  async batchUpdateNotes(
    @Body() dto: BatchUpdateNotesDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchUpdateNotes(dto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.UPDATE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID nghiên cứu khoa học' })
  @ApiBody({ type: UpdateScientificResearchDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateScientificResearchDto,
  ): Promise<ScientificResearchEntity> {
    return this.researchService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.DELETE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID nghiên cứu khoa học' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.researchService.remove(id);
  }

  @Get('stats')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.STATS.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.STATS.value)
  @ApiQuery({ type: GetStatsScientificResearchDto })
  getStats(@Query() query: GetStatsScientificResearchDto) {
    return this.statsService.getStats(query);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchTrainingApprove(dto, permission, isAdmin);
  }

  @Post('batch-academy-approve')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH.BATCH_ACADEMY_APPROVE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH.BATCH_ACADEMY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchAcademyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchAcademyApprove(dto, permission, isAdmin);
  }
}
