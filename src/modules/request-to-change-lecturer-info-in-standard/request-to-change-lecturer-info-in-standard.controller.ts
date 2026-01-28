import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
} from './request-to-change-lecturer-info-in-standard.dto';
import { RequestToChangeLecturerInfoInStandardService } from './request-to-change-lecturer-info-in-standard.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Yêu cầu thay đổi thông tin giảng viên trong quy chuẩn')
@Controller('request-to-change-lecturer-info-in-standard')
export class RequestToChangeLecturerInfoInStandardController {
  constructor(private readonly requestService: RequestToChangeLecturerInfoInStandardService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo yêu cầu thay đổi thông tin giảng viên mới' })
  @ApiBody({ type: CreateRequestToChangeLecturerInfoInStandardDto })
  async create(@Body() createDto: CreateRequestToChangeLecturerInfoInStandardDto) {
    return await this.requestService.create(createDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiQuery({ type: QueryRequestToChangeLecturerInfoInStandardDto })
  async findAll(@Query() queryDto: QueryRequestToChangeLecturerInfoInStandardDto) {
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
    summary: 'Ban hành tất cả yêu cầu thay đổi thông tin giảng viên đã được bộ giáo dục duyệt',
    description:
      'Endpoint này sẽ ban hành toàn bộ những yêu cầu mà đã được bộ giáo dục duyệt và cập nhật lecturerName trong standard và timetable tương ứng. Sử dụng batch operations để tối ưu hiệu suất.',
  })
  async publish() {
    return await this.requestService.publish();
  }
}
