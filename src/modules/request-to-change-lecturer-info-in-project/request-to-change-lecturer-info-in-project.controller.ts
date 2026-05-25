import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import { IdDto } from 'src/shared/dto/IdDto';
import {
  BatchRequestToChangeLecturerInfoInProjectDto,
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
} from './request-to-change-lecturer-info-in-project.dto';
import { RequestToChangeLecturerInfoInProjectService } from './request-to-change-lecturer-info-in-project.service';

@ApiTags('Yêu cầu thay đổi thông tin giảng viên trong đồ án')
@Controller('request-to-change-lecturer-info-in-project')
export class RequestToChangeLecturerInfoInProjectController {
  constructor(private readonly requestService: RequestToChangeLecturerInfoInProjectService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.CREATE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.CREATE.value)
  @ApiBody({ type: CreateRequestToChangeLecturerInfoInProjectDto })
  async create(@Body() createDto: CreateRequestToChangeLecturerInfoInProjectDto) {
    return await this.requestService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.LIST.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.LIST.value)
  @ApiQuery({ type: QueryRequestToChangeLecturerInfoInProjectDto })
  async findAll(@Query() queryDto: QueryRequestToChangeLecturerInfoInProjectDto) {
    return await this.requestService.findAll(queryDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.DELETE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.DELETE.value)
  async hardRemove(@Param() params: IdDto) {
    return await this.requestService.hardRemove(params.id);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateNotesDto })
  async batchUpdateNotes(@Body() dto: BatchUpdateNotesDto) {
    return await this.requestService.batchUpdateNotes(dto);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-training-approve')
  @ApiOperation({
    summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_TRAINING_APPROVE.description,
  })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchTrainingApprove(dto, permission, isAdmin);
  }

  @Post('batch-office-approve')
  @ApiOperation({
    summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_OFFICE_APPROVE.description,
  })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_OFFICE_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchOfficeApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchOfficeApprove(dto, permission, isAdmin);
  }

  @Post('publish')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.PUBLISH.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.PUBLISH.value)
  @ApiBody({ type: BatchRequestToChangeLecturerInfoInProjectDto })
  async publish(@Body() body: BatchRequestToChangeLecturerInfoInProjectDto) {
    return await this.requestService.publish(body);
  }
}
