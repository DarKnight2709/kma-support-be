import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import {
  CreateVisitingLecturerSupplementLinkDto,
  CreateVisitingLecturerDto,
  PreviewVisitingLecturerCodeDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  SubmitVisitingLecturerSupplementDto,
  UpdateVisitingLecturerDto,
  VerifyVisitingLecturerSupplementLinkDto,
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

  @Post(':id/supplement-link')
  @ApiOperation({ summary: 'Tạo link bổ sung thông tin giảng viên mời' })
  @Permissions([PERMISSIONS.VISITING_LECTURER.CREATE.value, PERMISSIONS.VISITING_LECTURER.UPDATE.value])
  createSupplementLink(
    @Param() params: VisitingLecturerParamDto,
    @Body() dto: CreateVisitingLecturerSupplementLinkDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.createSupplementLink(params.id, dto, permission, isAdmin);
  }

  @Public()
  @Post('supplement/:token/verify')
  @ApiOperation({ summary: 'Xác thực mã giảng viên trước khi bổ sung thông tin' })
  verifySupplementLink(@Param('token') token: string, @Body() dto: VerifyVisitingLecturerSupplementLinkDto) {
    return this.visitingLecturerService.verifySupplementLink(token, dto);
  }

  @Public()
  @Post('supplement/:token/submit')
  @ApiOperation({ summary: 'Gửi bổ sung thông tin giảng viên mời' })
  submitSupplement(@Param('token') token: string, @Body() dto: SubmitVisitingLecturerSupplementDto) {
    return this.visitingLecturerService.submitSupplement(token, dto);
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

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateNotesDto })
  async batchUpdateNotes(
    @Body() dto: BatchUpdateNotesDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.batchUpdateNotes(dto, permission, isAdmin);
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

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchTrainingApprove(dto, permission, isAdmin);
  }

  @Post('batch-academy-approve')
  @ApiOperation({ summary: PERMISSIONS.VISITING_LECTURER.BATCH_ACADEMY_APPROVE.description })
  @Permissions(PERMISSIONS.VISITING_LECTURER.BATCH_ACADEMY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchAcademyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchAcademyApprove(dto, permission, isAdmin);
  }
}
