import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { IdDto } from '../../shared/dto/IdDto';
import {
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

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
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
  @ApiBody({ type: BatchApprovalActionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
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
  @ApiBody({ type: BatchApprovalActionDto })
  async batchOfficeApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchOfficeApprove(dto, permission, isAdmin);
  }

  @Post('publish')
  @ApiOperation({ summary: PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.PUBLISH.description })
  @Permissions(PERMISSIONS.REQUEST_TO_CHANGE_LECTURER_INFO_IN_PROJECT.PUBLISH.value)
  async publish() {
    return await this.requestService.publish();
  }
}
