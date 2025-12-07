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
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
  RequestToChangeLecturerInfoInProjectParamDto,
  UpdateRequestToChangeLecturerInfoInProjectDto,
} from './request-to-change-lecturer-info-in-project.dto';
import { RequestToChangeLecturerInfoInProjectService } from './request-to-change-lecturer-info-in-project.service';

@ApiTags('Yêu cầu thay đổi thông tin giảng viên đồ án')
@Controller('request-to-change-lecturer-info-in-project')
export class RequestToChangeLecturerInfoInProjectController {
  constructor(
    private readonly requestService: RequestToChangeLecturerInfoInProjectService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo yêu cầu thay đổi thông tin giảng viên mới' })
  @ApiBody({ type: CreateRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({
    status: 201,
    description: 'Yêu cầu thay đổi thông tin giảng viên đã được tạo thành công',
  })
  @ApiResponse({ status: 400, description: 'Dữ liệu đầu vào không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đồ án' })
  @ApiResponse({
    status: 409,
    description: 'Yêu cầu thay đổi thông tin giảng viên đã tồn tại',
  })
  async create(
    @Body() createDto: CreateRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.create(createDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách yêu cầu thay đổi thông tin giảng viên đồ án',
  })
  @ApiQuery({ type: QueryRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({
    status: 200,
    description:
      'Danh sách yêu cầu thay đổi thông tin giảng viên đã được lấy thành công',
  })
  async findAll(
    @Query() queryDto: QueryRequestToChangeLecturerInfoInProjectDto,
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
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body() updateDto: UpdateRequestToChangeLecturerInfoInProjectDto,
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
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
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
      'Ban hành tất cả yêu cầu thay đổi thông tin giảng viên đã được văn phòng duyệt',
    description:
      'Endpoint này sẽ ban hành toàn bộ những yêu cầu đã được văn phòng duyệt và cập nhật instructorName trong đồ án tương ứng. Sử dụng batch operations để tối ưu hiệu suất.',
  })
  @ApiResponse({
    status: 400,
    description: 'Không thể ban hành yêu cầu hoặc đã được ban hành trước đó',
  })
  async publish() {
    return await this.requestService.publish();
  }
}
