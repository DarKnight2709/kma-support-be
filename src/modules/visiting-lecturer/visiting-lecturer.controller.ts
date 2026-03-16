import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  CreateVisitingLecturerDto,
  PreviewVisitingLecturerCodeDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatisticsDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  UpdateVisitingLecturerDto,
  VisitingLecturerParamDto,
} from './visiting-lecturer.dto';
import { VisitingLecturerService } from './visiting-lecturer.service';

@ApiTags('Giảng viên mời')
@Controller('visiting-lecturers')
export class VisitingLecturerController {
  constructor(private readonly visitingLecturerService: VisitingLecturerService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.CREATE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createVisitingLecturerDto: CreateVisitingLecturerDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.create(createVisitingLecturerDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.LIST.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.LIST.value)
  findAll(
    @Query() queryDto: QueryVisitingLecturerDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.findAll(queryDto, permission, isAdmin);
  }

  @Get('class-stats')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.CLASS_STATS.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.CLASS_STATS.value)
  getClassStatsByVisitingLecturer(
    @Query() queryDto: QueryVisitingLecturerStatsWithPaginationDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.getClassStatsByVisitingLecturerRefactored(queryDto, permission, isAdmin);
  }

  @Get('preview-visiting-lecturer-code')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.PREVIEW_VISITING_LECTURER_CODE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.PREVIEW_VISITING_LECTURER_CODE.value)
  async previewVisitingLecturerCode(@Query() queryDto: PreviewVisitingLecturerCodeDto) {
    return await this.visitingLecturerService.generateVisitingLecturerCode(queryDto.facultyDepartmentId);
  }

  @Get('statistics')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.STATISTICS.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.STATISTICS.value)
  getStatistics(
    @Query() queryDto: QueryVisitingLecturerStatisticsDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.getStatistics(queryDto, permission, isAdmin);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.DETAIL.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.DETAIL.value)
  findOne(
    @Param() params: VisitingLecturerParamDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.findOneWithPermission(params.id, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.UPDATE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.UPDATE.value)
  update(
    @Param() params: VisitingLecturerParamDto,
    @Body() updateVisitingLecturerDto: UpdateVisitingLecturerDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.update(params.id, updateVisitingLecturerDto, permission, isAdmin);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.DELETE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(
    @Param() params: VisitingLecturerParamDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.hardRemove(params.id, permission, isAdmin);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchTrainingApprove(dto, permission, isAdmin);
  }

  @Post('batch-academy-approve')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.BATCH_ACADEMY_APPROVE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.BATCH_ACADEMY_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  async batchAcademyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchAcademyApprove(dto, permission, isAdmin);
  }
}
