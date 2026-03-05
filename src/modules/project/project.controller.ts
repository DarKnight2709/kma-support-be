import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadBodyDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  UpdateProjectDto,
  UpdateProjectNotesDto,
  UpdateProjectsByFilterDto,
} from './project.dto';
import { ProjectService } from './project.service';
import { WordFileValidator } from './word-file.validator';
import { ProjectWordParserService } from './word-parser.service';

@ApiTags('Projects - Đồ án')
@Controller('projects')
export class ProjectController {
  constructor(
    private readonly projectService: ProjectService,
    private readonly wordParserService: ProjectWordParserService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách đồ án' })
  async findAll(@Query() query: ProjectQueryDto) {
    return await this.projectService.findAll(query);
  }

  @Get('info-instructors')
  @ApiOperation({ summary: 'Lấy thông tin giảng viên hướng dẫn đồ án' })
  async findAllWithPermission(
    @Query() query: ProjectInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.findAllWithPermission(query, permission, isAdmin);
  }

  @Post('upload-word')
  @ApiOperation({
    summary: 'Upload danh sách đồ án từ file Word',
    description:
      'Upload file Word chứa danh sách đồ án. File có thể chứa nhiều bảng với cùng cấu trúc. ' +
      'Kiểm tra unique theo tổ hợp: năm học, đợt, mã SV, tên SV, tên đề tài, ngày bắt đầu, ngày kết thúc. ' +
      'Nếu đã tồn tại thì ghi đè (update), chưa có thì thêm mới (insert). ' +
      'Tự động parse và map giảng viên hướng dẫn. ' +
      'Tự động lấy khoa từ giảng viên hướng dẫn chính.',
  })
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Word và thông tin đợt đồ án',
    schema: {
      type: 'object',
      required: [
        'file',
        'educationalSystemId',
        'projectBatch',
        'academicYearId',
        'decisionNumber',
        'startDate',
        'endDate',
      ],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File Word chứa danh sách đồ án',
        },
        educationalSystemId: {
          type: 'string',
          format: 'uuid',
          description: 'ID hệ đào tạo',
        },
        projectBatch: {
          type: 'integer',
          description: 'Đợt đồ án',
        },
        academicYearId: {
          type: 'string',
          format: 'uuid',
          description: 'ID năm học',
        },
        facultyDepartmentId: {
          type: 'string',
          format: 'uuid',
          description: 'ID khoa/phòng ban',
        },
        decisionNumber: {
          type: 'string',
          description: 'Số quyết định',
        },
        startDate: {
          type: 'string',
          format: 'date-time',
          description: 'Ngày bắt đầu',
        },
        endDate: {
          type: 'string',
          format: 'date-time',
          description: 'Ngày kết thúc',
        },
        notes: {
          type: 'string',
          description: 'Ghi chú',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadWord(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), // 100MB
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Body() body: ProjectUploadBodyDto,
  ) {
    const wordData = await this.wordParserService.parseWordFile(file.buffer);

    const uploadDto: ProjectUploadDto = {
      educationalSystemId: body.educationalSystemId,
      projectBatch: body.projectBatch,
      academicYearId: body.academicYearId,
      decisionNumber: body.decisionNumber,
      startDate: new Date(body.startDate),
      endDate: new Date(body.endDate),
      notes: body.notes || undefined,
      facultyDepartmentId: body.facultyDepartmentId,
      data: wordData,
    };

    return await this.projectService.uploadFromWord(uploadDto);
  }

  @Post('publish')
  @ApiOperation({
    summary: 'Ban hành đồ án dự kiến thành chính thức',
    description:
      'Chuyển đồ án dự kiến sang đã ban hành. ' +
      'Tự động map giảng viên hướng dẫn và cập nhật isPublished = true. ' +
      'Có thể lọc theo năm học, đợt, khoa, loại đồ án.',
  })
  @HttpCode(HttpStatus.OK)
  async publishProjects(@Body() dto: PublishProjectsDto) {
    return await this.projectService.publishProjects(dto);
  }

  @Put('update-by-filter')
  @ApiOperation({
    summary: 'Cập nhật hàng loạt đồ án theo filter',
    description:
      'Cập nhật nhiều đồ án dự kiến cùng lúc theo filter (năm học, đợt, khoa, loại đồ án). ' +
      'Chỉ cập nhật được các đồ án dự kiến (chưa ban hành).',
  })
  @HttpCode(HttpStatus.OK)
  async updateByFilter(@Body() dto: UpdateProjectsByFilterDto) {
    return await this.projectService.updateByFilter(dto);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Cập nhật đồ án dự kiến',
    description: 'Chỉ cập nhật được đồ án dự kiến (chưa ban hành)',
  })
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() updateProjectDto: UpdateProjectDto): Promise<ProjectEntity> {
    return await this.projectService.update(id, updateProjectDto);
  }

  @Put(':id/notes')
  @ApiOperation({ summary: 'Cập nhật ghi chú cho đồ án' })
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateProjectNotesDto): Promise<ProjectEntity> {
    return await this.projectService.updateNotes(id, updateNotesDto);
  }

  // ============ APPROVAL ENDPOINTS ============

  @Post('published/batch-faculty-approve')
  @ApiOperation({
    summary: 'Khoa duyệt các đồ án chính thức được chọn',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('published/batch-training-approve')
  @ApiOperation({
    summary: 'Đào tạo duyệt các đồ án chính thức được chọn',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @Query() query: ProjectInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.batchTrainingApprove(dto, query, permission, isAdmin);
  }

  // ============ STATISTICS ENDPOINTS ============

  @Get('statistics/by-instructor')
  @ApiOperation({
    summary: 'Thống kê đồ án theo giảng viên hướng dẫn (có phân trang)',
    description:
      'Trả về danh sách giảng viên hướng dẫn và các đồ án họ đang hướng dẫn với thông tin hệ đào tạo. ' +
      'Tính số tiết quy chuẩn: Cao học = 35 tiết, Đại học = 25 tiết. ' +
      'Nếu có 2 giảng viên hướng dẫn: GVHD 1 nhận 60%, GVHD 2 nhận 40%.',
  })
  getProjectStatsByInstructor(@Query() queryDto: QueryProjectStatsWithPaginationDto) {
    return this.projectService.getProjectStatsByInstructor(queryDto);
  }
}
