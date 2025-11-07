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
  ApprovalActionDto,
  CreateRequestToChangeLecturerInfoInStandardDto,
  QueryRequestToChangeLecturerInfoInStandardDto,
  RejectionActionDto,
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

  // === APPROVAL WORKFLOW ENDPOINTS ===

  @Post(':id/faculty-approve')
  @ApiOperation({ summary: 'Khoa duyệt yêu cầu thay đổi thông tin giảng viên' })
  @ApiBody({ type: ApprovalActionDto })
  @ApiResponse({ status: 200, description: 'Khoa đã duyệt thành công' })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async facultyApprove(
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() approvalDto: ApprovalActionDto,
  ) {
    return await this.requestService.facultyApprove(params.id, approvalDto);
  }

  @Post(':id/training-approve')
  @ApiOperation({
    summary: 'Đào tạo duyệt yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: ApprovalActionDto })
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
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() approvalDto: ApprovalActionDto,
  ) {
    return await this.requestService.trainingApprove(params.id, approvalDto);
  }

  @Post(':id/training-reject-faculty')
  @ApiOperation({
    summary: 'Đào tạo bỏ duyệt khoa cho yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: RejectionActionDto })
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
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() rejectionDto: RejectionActionDto,
  ) {
    return await this.requestService.trainingRejectFaculty(
      params.id,
      rejectionDto,
    );
  }

  @Post(':id/education-approve')
  @ApiOperation({
    summary: 'Bộ giáo dục duyệt yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: ApprovalActionDto })
  @ApiResponse({ status: 200, description: 'Bộ giáo dục đã duyệt thành công' })
  @ApiResponse({
    status: 400,
    description: 'Chỉ có thể duyệt khi khoa và đào tạo đã duyệt trước đó',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async educationApprove(
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() approvalDto: ApprovalActionDto,
  ) {
    return await this.requestService.educationApprove(params.id, approvalDto);
  }

  @Post(':id/education-reject-training')
  @ApiOperation({
    summary:
      'Bộ giáo dục bỏ duyệt đào tạo cho yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: RejectionActionDto })
  @ApiResponse({
    status: 200,
    description: 'Bộ giáo dục đã bỏ duyệt đào tạo thành công',
  })
  @ApiResponse({
    status: 400,
    description: 'Không thể bỏ duyệt vì đào tạo chưa được duyệt',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async educationRejectTraining(
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() rejectionDto: RejectionActionDto,
  ) {
    return await this.requestService.educationRejectTraining(
      params.id,
      rejectionDto,
    );
  }

  @Post(':id/education-reject')
  @ApiOperation({
    summary:
      'Bộ giáo dục bỏ duyệt toàn bộ yêu cầu thay đổi thông tin giảng viên',
  })
  @ApiBody({ type: RejectionActionDto })
  @ApiResponse({
    status: 200,
    description: 'Bộ giáo dục đã bỏ duyệt thành công',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy yêu cầu thay đổi thông tin giảng viên',
  })
  async educationReject(
    @Param() params: RequestToChangeLecturerInfoInStandardParamDto,
    @Body() rejectionDto: RejectionActionDto,
  ) {
    return await this.requestService.educationReject(params.id, rejectionDto);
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
    status: 200,
    description:
      'Ban hành thành công, trả về số lượng yêu cầu đã được ban hành',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'Thông báo kết quả' },
        publishedCount: {
          type: 'number',
          description: 'Số lượng yêu cầu đã ban hành',
        },
        totalRequests: {
          type: 'number',
          description: 'Tổng số yêu cầu được xử lý',
        },
        standardsUpdated: {
          type: 'number',
          description: 'Số bản ghi standard đã cập nhật',
        },
        timetablesUpdated: {
          type: 'number',
          description: 'Số bản ghi timetable đã cập nhật',
        },
        lecturersParsed: {
          type: 'number',
          description: 'Số lecturerName đã được parse và gán giảng viên',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Không thể ban hành yêu cầu hoặc đã được ban hành trước đó',
  })
  async publish() {
    return await this.requestService.publish();
  }
}
