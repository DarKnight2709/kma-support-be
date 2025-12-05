import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { StandardEntity } from 'src/database/entities/standard.entity';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import {
  BatchApprovalActionDto,
  DeleteStandardByFiltersDto,
  PublishOfficialStandardsDto,
  RejectionActionDto,
  StandardBatchApprovalDto,
  StandardQueryDto,
  StandardUploadDto,
  UpdateExpectedStandardsBatchDto,
  UpdateOfficialStandardDto,
  UpdateStandardDto,
  UpdateStandardNotesDto,
} from './standard.dto';
import { StandardService } from './standard.service';
import { WordFileValidator } from './word-file.validator';
import { StandardWordParserService } from './word-parser.service';

@ApiTags('Standards - Quy chuẩn')
@Controller('standards')
export class StandardController {
  constructor(
    private readonly standardService: StandardService,
    private readonly wordParserService: StandardWordParserService,
  ) {}

  // @Post()
  // @ApiOperation({ summary: 'Tạo quy chuẩn mới' })
  // @HttpCode(HttpStatus.CREATED)
  // async create(@Body() createStandardDto: CreateStandardDto) {
  //   return await this.standardService.create(createStandardDto);
  // }

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách quy chuẩn (các lớp học phần đã quy chuẩn)',
  })
  async findAll(@Query() query: StandardQueryDto) {
    return await this.standardService.findAll(query);
  }

  @Get('info-lecturers')
  @ApiOperation({
    summary: 'Thông tin giảng viên theo lớp',
  })
  async findAllWithPermission(
    @Query() query: StandardQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardService.findAllWithPermission(
      query,
      permission,
      isAdmin,
    );
  }

  @Delete()
  @ApiOperation({ summary: 'Xóa quy chuẩn theo các filter' })
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: DeleteStandardByFiltersDto) {
    await this.standardService.deleteByFilters(query);
    return { message: 'Xóa quy chuẩn thành công' };
  }

  @Post('upload-word')
  @ApiOperation({ summary: 'Upload quy chuẩn từ file Word' })
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Word chứa dữ liệu quy chuẩn',
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1')
          .toString('utf8')
          .normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadWord(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), // 10MB
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    // Parse Word file and convert to DTO
    const wordData = await this.wordParserService.parseWordFile(file.buffer);
    const uploadDto: StandardUploadDto = {
      data: wordData,
    };

    return await this.standardService.uploadFromWord(uploadDto);
  }

  @Post('publish-official')
  @ApiOperation({
    summary: 'Ban hành quy chuẩn chính thức',
    description:
      'Chuyển quy chuẩn dự kiến sang quy chuẩn chính thức. ' +
      'Tự động map giảng viên, khoa, hệ đào tạo và cập nhật isOfficialStandard = true. ' +
      'Có thể lọc theo năm học và kỳ học, nếu không truyền gì sẽ chuyển toàn bộ quy chuẩn dự kiến.',
  })
  @HttpCode(HttpStatus.OK)
  async publishOfficialStandards(@Body() dto: PublishOfficialStandardsDto) {
    return await this.standardService.publishOfficialStandards(dto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Lấy thông tin quy chuẩn theo ID',
  })
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<StandardEntity> {
    return await this.standardService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật thông tin quy chuẩn' })
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateStandardDto: UpdateStandardDto,
  ): Promise<StandardEntity> {
    return await this.standardService.update(id, updateStandardDto);
  }

  @Patch(':id/notes')
  @ApiOperation({ summary: 'Cập nhật ghi chú cho quy chuẩn' })
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(
    @Param('id') id: string,
    @Body() updateNotesDto: UpdateStandardNotesDto,
  ): Promise<StandardEntity> {
    return await this.standardService.updateNotes(id, updateNotesDto);
  }

  @Patch('expected/batch-update')
  @ApiOperation({
    summary: 'Cập nhật hàng loạt quy chuẩn dự kiến',
    description:
      'Cập nhật ngày bắt đầu và/hoặc ngày kết thúc cho nhiều quy chuẩn dự kiến cùng lúc. ' +
      'Có thể lọc theo khoa/phòng ban, học phần, năm học, kỳ học. ' +
      'Nếu không truyền filter sẽ cập nhật tất cả quy chuẩn dự kiến.',
  })
  @HttpCode(HttpStatus.OK)
  async batchUpdateExpectedStandards(
    @Body() dto: UpdateExpectedStandardsBatchDto,
  ) {
    return await this.standardService.batchUpdateExpectedStandards(dto);
  }

  @Patch('official/:id')
  @ApiOperation({
    summary: 'Cập nhật quy chuẩn chính thức',
    description:
      'Chỉ cho phép cập nhật: ' +
      '• Giảng viên giảng dạy: truyền firstLecturerId/secondLecturerId kèm với isFirstVisitingLecturer/isSecondVisitingLecturer để xác định loại giảng viên (true = GVM, false = cơ hữu). ' +
      '• Khoa (facultyDepartmentId), Hệ đào tạo (educationalSystemId), Ngày bắt đầu (startDate), Ngày kết thúc (endDate). ' +
      '• Không cho phép cập nhật lecturerName và các field khác.',
  })
  @ApiParam({ name: 'id', description: 'ID quy chuẩn chính thức' })
  @HttpCode(HttpStatus.OK)
  async updateOfficialStandard(
    @Param('id') id: string,
    @Body() updateDto: UpdateOfficialStandardDto,
  ): Promise<StandardEntity> {
    return await this.standardService.updateOfficialStandard(id, updateDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa quy chuẩn' })
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<{ message: string }> {
    await this.standardService.remove(id);
    return { message: 'Xóa quy chuẩn thành công' };
  }

  // ============ APPROVAL ENDPOINTS ============

  // Khoa duyệt các quy chuẩn chính thức được chọn
  @Post('official/batch-faculty-approve')
  @ApiOperation({
    summary: 'Khoa duyệt các quy chuẩn chính thức được chọn',
    description: 'Khoa có thể duyệt bất cứ lúc nào',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(@Body() dto: BatchApprovalActionDto) {
    return await this.standardService.batchFacultyApprove(dto);
  }

  @Post('official/batch-training-approve')
  @ApiOperation({
    summary: 'Đào tạo duyệt các quy chuẩn chính thức được chọn',
    description: 'Chỉ được duyệt khi khoa đã duyệt trước đó',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(@Body() dto: BatchApprovalActionDto) {
    return await this.standardService.batchTrainingApprove(dto);
  }

  // @Post('official/:id/faculty-approve')
  // @ApiOperation({
  //   summary: 'Khoa duyệt quy chuẩn chính thức',
  //   description: 'Khoa có thể duyệt bất cứ lúc nào',
  // })
  // @ApiParam({ name: 'id', description: 'ID quy chuẩn chính thức' })
  // @HttpCode(HttpStatus.OK)
  // async facultyApprove(
  //   @Param('id') id: string,
  //   @Body() approvalDto: ApprovalActionDto,
  // ) {
  //   return await this.standardService.facultyApprove(id, approvalDto);
  // }

  // @Post('official/:id/training-approve')
  // @ApiOperation({
  //   summary: 'Đào tạo duyệt quy chuẩn chính thức',
  //   description: 'Chỉ được duyệt khi khoa đã duyệt trước đó',
  // })
  // @ApiParam({ name: 'id', description: 'ID quy chuẩn chính thức' })
  // @HttpCode(HttpStatus.OK)
  // async trainingApprove(
  //   @Param('id') id: string,
  //   @Body() approvalDto: ApprovalActionDto,
  // ) {
  //   return await this.standardService.trainingApprove(id, approvalDto);
  // }

  // @Post('official/:id/training-reject-faculty')
  // @ApiOperation({
  //   summary: 'Đào tạo bỏ duyệt của Khoa',
  //   description:
  //     'Đào tạo bỏ duyệt của Khoa, đồng thời reset trạng thái duyệt của Đào tạo và Văn phòng',
  // })
  // @ApiParam({ name: 'id', description: 'ID quy chuẩn chính thức' })
  // @HttpCode(HttpStatus.OK)
  // async trainingRejectFaculty(
  //   @Param('id') id: string,
  //   @Body() rejectionDto: RejectionActionDto,
  // ) {
  //   return await this.standardService.trainingRejectFaculty(id, rejectionDto);
  // }

  @Post('official/office-approve')
  @ApiOperation({
    summary: 'Văn phòng duyệt hàng loạt quy chuẩn chính thức',
    description:
      'Duyệt tất cả quy chuẩn đã được đào tạo duyệt theo filter (năm học, kỳ học, khoa). ' +
      'Nếu không truyền filter sẽ duyệt tất cả quy chuẩn đã được đào tạo duyệt.',
  })
  @HttpCode(HttpStatus.OK)
  async officeApprove(@Body() dto: StandardBatchApprovalDto) {
    return await this.standardService.officeApprove(dto);
  }

  @Post('official/:id/office-reject-training')
  @ApiOperation({
    summary: 'Văn phòng bỏ duyệt của Đào tạo',
    description:
      'Văn phòng bỏ duyệt của Đào tạo, đồng thời reset trạng thái duyệt của Văn phòng',
  })
  @ApiParam({ name: 'id', description: 'ID quy chuẩn chính thức' })
  @HttpCode(HttpStatus.OK)
  async officeRejectTraining(
    @Param('id') id: string,
    @Body() rejectionDto: RejectionActionDto,
  ) {
    return await this.standardService.officeRejectTraining(id, rejectionDto);
  }
}
