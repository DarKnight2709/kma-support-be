import { Body, Controller, Delete, Get, Post, Put, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import {
  BatchRequestToChangeLecturerInfoInStandardDto,
  BatchUpdateRequestToChangeLecturerInfoInStandardDto,
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
} from './request-to-change-lecturer-info-in-standard.dto';
import { RequestToChangeLecturerInfoInStandardService } from './request-to-change-lecturer-info-in-standard.service';

@ApiTags('Yêu cầu thay đổi thông tin giảng viên trong quy chuẩn')
@Controller('request-to-change-lecturer-info-in-standard')
export class RequestToChangeLecturerInfoInStandardController {
  constructor(private readonly requestService: RequestToChangeLecturerInfoInStandardService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.CREATE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.CREATE.value)
  @ApiBody({ type: CreateRequestToChangeLecturerInfoInStandardDto })
  async create(@Body() createDto: CreateRequestToChangeLecturerInfoInStandardDto) {
    return await this.requestService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.LIST.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.LIST.value)
  @ApiQuery({ type: QueryRequestToChangeLecturerInfoInStandardDto })
  async findAll(@Query() queryDto: QueryRequestToChangeLecturerInfoInStandardDto) {
    return await this.requestService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.UPDATE.description })
  @ApiBody({ type: BatchUpdateRequestToChangeLecturerInfoInStandardDto })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.UPDATE.value)
  update(@Body() body: BatchUpdateRequestToChangeLecturerInfoInStandardDto) {
    return this.requestService.batchUpdate(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.DELETE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.DELETE.value)
  async delete(@Body() body: BatchRequestToChangeLecturerInfoInStandardDto) {
    return await this.requestService.batchDelete(body.ids);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateNotesDto })
  async batchUpdateNotes(@Body() dto: BatchUpdateNotesDto) {
    return await this.requestService.batchUpdateNotes(dto);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchTrainingApprove(dto, permission, isAdmin);
  }

  @Post('batch-office-approve')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.BATCH_OFFICE_APPROVE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.BATCH_OFFICE_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  async batchOfficeApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchOfficeApprove(dto, permission, isAdmin);
  }

  @Post('publish')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.PUBLISH.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_STANDARD.PUBLISH.value)
  @ApiBody({ type: BatchRequestToChangeLecturerInfoInStandardDto })
  async publish(@Body() body: BatchRequestToChangeLecturerInfoInStandardDto) {
    return await this.requestService.publish(body);
  }
}
