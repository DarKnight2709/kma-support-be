import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Query,
  Res,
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
import { Response } from 'express';
import { Readable } from 'node:stream';
import { ProjectEntity } from 'src/database/entities/project.entity';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { ExportProjectAppendixService } from './export/export-project-appendix.service';
import { SupportingAppendixExportProjectService } from './export/supporting-appendix-export-project.service';
import { ProjectContractFormService } from './project-contract-form.service';
import {
  CreateProjectContractNumberDto,
  ExpectedProjectContractDto,
  ExportProjectAppendixDto,
  ExportProjectContractsDto,
  PreviewContractProjectDto,
  PreviewProjectContractNumberDto,
  ProjectContractToApproveDto,
  ProjectQueryDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  QuerySupportingAppendixExportProjectDto,
  UpdateProjectDto,
  UpdateProjectNotesDto,
  UpdateProjectsByFilterDto,
  BatchApproveDto,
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
    private readonly exportProjectAppendixService: ExportProjectAppendixService,
    private readonly supportingAppendixExportService: SupportingAppendixExportProjectService,
    private readonly projectContractFormService: ProjectContractFormService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách đồ án' })
  async findAll(@Query() query: ProjectQueryDto) {
    return await this.projectService.findAll(query);
  }

  @Get('info-instructors')
  @ApiOperation({ summary: 'Lấy thông tin giảng viên hướng dẫn đồ án' })
  async findAllWithPermission(
    @Query() query: Omit<ProjectQueryDto, 'isPublished'>,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.findAllWithPermission(
      query,
      permission,
      isAdmin,
    );
  }

  // ============ EXPORT ENDPOINTS ============

  @Get('export-appendix')
  @ApiOperation({
    summary: 'Xuất phụ lục hợp đồng đồ án',
    description:
      'Xuất phụ lục hợp đồng đồ án cho giảng viên mời. ' +
      'Số tiết: Đại học = 25 tiết, Cao học = 35 tiết. ' +
      'Nếu có 2 GVHD: GVHD 1 nhận 60%, GVHD 2 nhận 40%.',
  })
  async exportAppendix(
    @Query() dto: ExportProjectAppendixDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { buffer, filename } =
      await this.exportProjectAppendixService.exportProjectContract(
        dto,
        permission,
        isAdmin,
      );

    const stream = Readable.from(buffer);

    // Set response headers
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': buffer.length,
    });

    // Send response
    stream.pipe(res);
  }

  @Get('supporting-appendix-export')
  @ApiOperation({
    summary: 'Xuất Supporting Appendix - Phụ lục minh chứng đồ án',
    description:
      'Xuất phụ lục minh chứng (file hồ sơ) của giảng viên mời hướng dẫn đồ án.',
  })
  async exportSupportingAppendix(
    @Query() queryDto: QuerySupportingAppendixExportProjectDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    try {
      const { archive, filename, metadata } =
        await this.supportingAppendixExportService.exportSupportingAppendix(
          queryDto,
          permission,
          isAdmin,
        );

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(filename)}"`,
      );
      res.setHeader('X-Total-Files', metadata.totalFiles.toString());
      res.setHeader('X-Total-Lecturers', metadata.totalLecturers.toString());
      res.setHeader('X-File-Size', metadata.size.toString());

      archive.pipe(res);
      archive.finalize();
    } catch (error: any) {
      throw new HttpException(
        error?.message || 'Không thể xuất phụ lục minh chứng đồ án',
        error?.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('export-contracts')
  @ApiOperation({ summary: 'Xuất hợp đồng đồ án' })
  async exportContracts(
    @Query() queryDto: ExportProjectContractsDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const {
      archive,
      yearCode,
      projectBatch,
      facultyDepartment,
      educationalSystem,
    } = await this.projectContractFormService.generateContractsZipRefactored(
      queryDto,
      permission,
      isAdmin,
    );

    if (!archive) {
      throw new BadRequestException('Không thể tạo file xuất hợp đồng đồ án');
    }

    // Tạo tên file zip
    const fileName =
      sanitizeFilename(
        `HopDong_DoAn_Dot${projectBatch}_${yearCode}_${facultyDepartment || 'TatCaKhoa'}_${educationalSystem || 'TatCaHe'}`,
      ) + '.zip';

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
    });

    archive.pipe(res);
    await archive.finalize();
  }

  @Get('preview-contract')
  @ApiOperation({ summary: 'Xem trước hợp đồng đồ án' })
  async previewContracts(
    @Query() queryDto: PreviewContractProjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const res =
      await this.projectContractFormService.generateAndUploadContractForLecturerRefactored(
        queryDto,
        permission,
        isAdmin,
      );
    return res;
  }

  // ============ CONTRACT NUMBER ENDPOINTS ============

  @Get('expected-contracts')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng đồ án dự kiến' })
  getExpectedProjectContract(@Query() queryDto: ExpectedProjectContractDto) {
    return this.projectService.getExpectedProjectContract(queryDto);
  }

  @Get('contracts-to-approve')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng đồ án cần phê duyệt' })
  getProjectContractToApprove(@Query() queryDto: ProjectContractToApproveDto) {
    return this.projectService.getProjectContractToApprove(queryDto);
  }

  @Get('preview-contract-numbers')
  @ApiOperation({ summary: 'Xem trước số hợp đồng và số thanh lý cho đồ án' })
  previewProjectContractNumbers(
    @Query() queryDto: PreviewProjectContractNumberDto,
  ) {
    return this.projectService.previewProjectContractNumbers(queryDto);
  }

  @Post('create-contract-numbers')
  @ApiOperation({ summary: 'Tạo số hợp đồng và số thanh lý cho đồ án' })
  createProjectContractNumbers(
    @Body() createDto: CreateProjectContractNumberDto,
  ) {
    return this.projectService.createProjectContractNumbers(createDto);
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
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), // 100MB
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Body() body: Omit<ProjectUploadDto, 'data'>,
  ) {
    // Parse Word file
    const wordData = await this.wordParserService.parseWordFile(file.buffer);

    // Create upload DTO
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

  @Patch('update-by-filter')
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

  @Patch(':id')
  @ApiOperation({
    summary: 'Cập nhật đồ án dự kiến',
    description: 'Chỉ cập nhật được đồ án dự kiến (chưa ban hành)',
  })
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateProjectDto: UpdateProjectDto,
  ): Promise<ProjectEntity> {
    return await this.projectService.update(id, updateProjectDto);
  }

  @Patch(':id/notes')
  @ApiOperation({ summary: 'Cập nhật ghi chú cho đồ án' })
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(
    @Param('id') id: string,
    @Body() updateNotesDto: UpdateProjectNotesDto,
  ): Promise<ProjectEntity> {
    return await this.projectService.updateNotes(id, updateNotesDto);
  }

  // ============ APPROVAL ENDPOINTS ============

  // Khoa duyệt các đồ án chính thức được chọn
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
    return await this.projectService.batchFacultyApprove(
      dto,
      permission,
      isAdmin,
    );
  }

  @Post('published/batch-training-approve')
  @ApiOperation({
    summary: 'Đào tạo duyệt các đồ án chính thức được chọn',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.batchTrainingApprove(
      dto,
      permission,
      isAdmin,
    );
  }

  @Post('published/batch-office-reject')
  @ApiOperation({
    summary: 'Văn phòng bỏ duyệt đào tạo hàng loạt đồ án chính thức',
  })
  @HttpCode(HttpStatus.OK)
  async officeReject(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.batchOfficeReject(
      dto,
      permission,
      isAdmin,
    );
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
  getProjectStatsByInstructor(
    @Query() queryDto: QueryProjectStatsWithPaginationDto,
  ) {
    return this.projectService.getProjectStatsByInstructor(queryDto);
  }



  @Post('batch-approve')
    @ApiOperation({ summary: 'Duyệt hàng loạt hợp đồng giảng viên mời' })
    batchApproveContracts(@Body() batchApproveDto: BatchApproveDto) {
      return this.projectService.batchApproveContracts(batchApproveDto);
    }
}
