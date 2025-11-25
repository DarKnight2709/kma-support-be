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
  ApprovalActionRequestToChangeLecturerInfoInProjectDto,
  CreateRequestToChangeLecturerInfoInProjectDto,
  QueryRequestToChangeLecturerInfoInProjectDto,
  RejectionActionRequestToChangeLecturerInfoInProjectDto,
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

  // === APPROVAL WORKFLOW ENDPOINTS ===

  @Post(':id/faculty-approve')
  @ApiOperation({ summary: 'Khoa duyệt yêu cầu thay đổi thông tin giảng viên' })
  @ApiBody({ type: ApprovalActionRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({ status: 200, description: 'Khoa đã duyệt thành công' })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async facultyApprove(
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body() approvalDto: ApprovalActionRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.facultyApprove(params.id, approvalDto);
  }

  @Post(':id/training-approve')
  @ApiOperation({
    summary: 'Đào tạo duyệt yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: ApprovalActionRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({ status: 200, description: 'Đào tạo đã duyệt thành công' })
  @ApiResponse({
    status: 400,
    description: 'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async trainingApprove(
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body() approvalDto: ApprovalActionRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.trainingApprove(params.id, approvalDto);
  }

  @Post(':id/training-reject-faculty')
  @ApiOperation({
    summary: 'Đào tạo bỏ duyệt khoa cho yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: RejectionActionRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({
    status: 200,
    description: 'Đào tạo đã bỏ duyệt khoa thành công',
  })
  @ApiResponse({
    status: 400,
    description: 'Không thể bỏ duyệt vì khoa chưa được duyệt',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async trainingRejectFaculty(
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body()
    rejectionDto: RejectionActionRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.trainingRejectFaculty(
      params.id,
      rejectionDto,
    );
  }

  @Post(':id/office-approve')
  @ApiOperation({
    summary: 'Văn phòng duyệt yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: ApprovalActionRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({ status: 200, description: 'Văn phòng đã duyệt thành công' })
  @ApiResponse({
    status: 400,
    description: 'Chỉ có thể duyệt khi khoa và đào tạo đã duyệt trước đó',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async officeApprove(
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body() approvalDto: ApprovalActionRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.officeApprove(params.id, approvalDto);
  }

  @Post(':id/office-reject-training')
  @ApiOperation({
    summary:
      'Văn phòng bỏ duyệt đào tạo cho yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: RejectionActionRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({
    status: 200,
    description: 'Văn phòng đã bỏ duyệt đào tạo thành công',
  })
  @ApiResponse({
    status: 400,
    description: 'Không thể bỏ duyệt vì đào tạo chưa được duyệt',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async officeRejectTraining(
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body()
    rejectionDto: RejectionActionRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.officeRejectTraining(
      params.id,
      rejectionDto,
    );
  }

  @Post(':id/office-reject')
  @ApiOperation({
    summary: 'Văn phòng bỏ duyệt toàn bộ yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: RejectionActionRequestToChangeLecturerInfoInProjectDto })
  @ApiResponse({
    status: 200,
    description: 'Văn phòng đã bỏ duyệt thành công',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async officeReject(
    @Param() params: RequestToChangeLecturerInfoInProjectParamDto,
    @Body()
    rejectionDto: RejectionActionRequestToChangeLecturerInfoInProjectDto,
  ) {
    return await this.requestService.officeReject(params.id, rejectionDto);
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
