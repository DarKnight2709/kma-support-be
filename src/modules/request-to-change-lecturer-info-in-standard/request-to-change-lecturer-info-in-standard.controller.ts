import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
  RequestToChangeLecturerInfoInStandardParamDto,
  UpdateRequestToChangeLecturerInfoInStandardDto,
} from './request-to-change-lecturer-info-in-standard.dto';
import { RequestToChangeLecturerInfoInStandardService } from './request-to-change-lecturer-info-in-standard.service';

@ApiTags('Yêu cầu thay đổi thông tin giảng viên trong quy chuẩn')
@Controller('request-to-change-lecturer-info-in-standard')
export class RequestToChangeLecturerInfoInStandardController {
  constructor(
    private readonly requestService: RequestToChangeLecturerInfoInStandardService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo yêu cầu thay đổi thông tin giảng viên mới' })
  @ApiBody({ type: CreateRequestToChangeLecturerInfoInStandardDto })
  @ApiResponse({
    status: 201,
    description: 'Yêu cầu thay đổi thông tin giảng viên đã được tạo thành công',
  })
  @ApiResponse({ status: 400, description: 'Dữ liệu đầu vào không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy quy chuẩn' })
  @ApiResponse({
    status: 409,
    description: 'Yêu cầu thay đổi thông tin giảng viên đã tồn tại',
  })
  async create(
    @Body() createDto: CreateRequestToChangeLecturerInfoInStandardDto,
  ) {
    return await this.requestService.create(createDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiQuery({ type: QueryRequestToChangeLecturerInfoInStandardDto })
  @ApiResponse({
    status: 200,
    description:
      'Danh sách yêu cầu thay đổi thông tin giảng viên đã được lấy thành công',
  })
  async findAll(
    @Query() queryDto: QueryRequestToChangeLecturerInfoInStandardDto,
  ) {
    return await this.requestService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật yêu cầu thay đổi thông tin giảng viên' })
  @ApiResponse({
    status: 200,
    description:
      'Yêu cầu thay đổi thông tin giảng viên đã được cập nhật thành công',
  })
  @ApiResponse({ status: 400, description: 'Dữ liệu đầu vào không hợp lệ' })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiResponse({
    status: 409,
    description: 'Yêu cầu thay đổi thông tin giảng viên đã tồn tại',
  })
  async update(
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() updateDto: UpdateRequestToChangeLecturerInfoInStandardDto,
  ) {
    return await this.requestService.update(params.id, updateDto);
  }

  @Delete(':id/hard')
  @ApiOperation({
    summary: 'Xóa vĩnh viễn yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiResponse({
    status: 200,
    description:
      'Yêu cầu thay đổi thông tin giảng viên đã được xóa vĩnh viễn thành công',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async hardRemove(
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
  ) {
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
    return await this.requestService.batchFacultyApprove(
      dto,
      permission,
      isAdmin,
    );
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
    return await this.requestService.batchTrainingApprove(
      dto,
      permission,
      isAdmin,
    );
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
    return await this.requestService.batchOfficeApprove(
      dto,
      permission,
      isAdmin,
    );
  }

  // === PUBLISH ENDPOINT ===
  @Post('publish')
  @ApiOperation({
    summary:
      'Ban hành tất cả yêu cầu thay đổi thông tin giảng viên đã được bộ giáo dục duyệt',
    description:
      'Endpoint này sẽ ban hành toàn bộ những yêu cầu mà đã được bộ giáo dục duyệt và cập nhật lecturerName trong standard và timetable tương ứng. Sử dụng batch operations để tối ưu hiệu suất.',
  })
  @ApiResponse({
    status: 400,
    description: 'Không thể ban hành yêu cầu hoặc đã được ban hành trước đó',
  })
  async publish() {
    return await this.requestService.publish();
  }
}
