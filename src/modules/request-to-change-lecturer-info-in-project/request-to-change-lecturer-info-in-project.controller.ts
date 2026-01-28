import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
} from './request-to-change-lecturer-info-in-project.dto';
import { RequestToChangeLecturerInfoInProjectService } from './request-to-change-lecturer-info-in-project.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Yêu cầu thay đổi thông tin giảng viên đồ án')
@Controller('request-to-change-lecturer-info-in-project')
export class RequestToChangeLecturerInfoInProjectController {
  constructor(private readonly requestService: RequestToChangeLecturerInfoInProjectService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo yêu cầu thay đổi thông tin giảng viên mới' })
  @ApiBody({ type: CreateRequestToChangeLecturerInfoInProjectDto })
  async create(@Body() createDto: CreateRequestToChangeLecturerInfoInProjectDto) {
    return await this.requestService.create(createDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách yêu cầu thay đổi thông tin giảng viên đồ án',
  })
  @ApiQuery({ type: QueryRequestToChangeLecturerInfoInProjectDto })
  async findAll(@Query() queryDto: QueryRequestToChangeLecturerInfoInProjectDto) {
    return await this.requestService.findAll(queryDto);
  }

  @Delete(':id/hard')
  @ApiOperation({
    summary: 'Xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên',
  })
  async hardRemove(@Param() params: IdDto) {
    return await this.requestService.hardRemove(params.id);
  }

  // === APPROVAL ENDPOINTS ===
  @Post('batch-faculty-approve')
  @ApiOperation({
    summary: 'Duyệt batch yêu cầu thay đổi thông tin giảng viên của khoa',
  })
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
    summary: 'Duyệt batch yêu cầu thay đổi thông tin giảng viên của đào tạo',
  })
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
    summary: 'Duyệt batch yêu cầu thay đổi thông tin giảng viên của văn phòng',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchOfficeApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.requestService.batchOfficeApprove(dto, permission, isAdmin);
  }

  // === PUBLISH ENDPOINT ===
  @Post('publish')
  @ApiOperation({
    summary: 'Ban hành tất cả yêu cầu thay đổi thông tin giảng viên đã được văn phòng duyệt',
    description:
      'Endpoint này sẽ ban hành toàn bộ những yêu cầu đã được văn phòng duyệt và cập nhật instructorName trong đồ án tương ứng. Sử dụng batch operations để tối ưu hiệu suất.',
  })
  async publish() {
    return await this.requestService.publish();
  }
}
