import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import {
  ConvertProjectToContractDto,
  ExpectedProjectContractDto,
  ProjectContractToApproveDto,
  VistingLecturerProjectStatisticsDto,
} from 'src/modules/contract/dtos/project-contract.dto';
import {
  ConvertStandardToContractDto,
  ExpectedStandardContractDto,
  StandardContractToApproveDto,
  VistingLecturerClassStatisticsDto,
} from 'src/modules/contract/dtos/standard-contract.dto';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { Readable } from 'stream';
import { WordFileValidator } from '../standard/word-file.validator';
import { ApproveContractsProjectsService } from './approve-contracts/approve-contracts-projects.service';
import { ApproveContractsService } from './approve-contracts/approve-contracts.service';
import { ProjectContractService } from './base/project-contract.service';
import { StandardContractService } from './base/standard-contract.service';
import { ContractFormService } from './contract-form.service';
import { ContractNumberProjectService } from './contract-numbers/contract-number-project.service';
import { ContractNumberService } from './contract-numbers/contract-number-standard.service';
import {
  BatchApproveDto,
  BatchApproveProjectDto,
  CreateContractNumberDto,
  CreateProjectContractNumberDto,
  ExportAppendixDto,
  ExportAppendixProjectDto,
  ExportContractsDto,
  ExportProjectContractsDto,
  ExportSupportingAppendixDto,
  ExportSupportingAppendixProjectDto,
  PreviewContractDto,
  PreviewContractNumberDto,
  PreviewContractProjectDto,
  PreviewProjectContractNumberDto,
  SaveProjectContractsDto,
  SaveStandardContractsDto,
  UploadContractFormDto,
} from './contract.dto';
import { ExportAppendixProjectService } from './export/project/export-appendix-project.service';
import { ExportContractProjectService } from './export/project/export-contract-project.service';
import { ExportSupportingAppendixProjectService } from './export/project/export-supporting-appendix-project.service';
import { ExportAppendixService } from './export/standard/export-appendix.service';
import { ExportContractService } from './export/standard/export-contract.service';
import { ExportSupportingAppendixService } from './export/standard/export-supporting-appendix.service';

@ApiTags('Hợp đồng')
@Controller('contract')
export class ContractController {
  constructor(
    private readonly contractService: StandardContractService,
    private readonly contractFormService: ContractFormService,
    private readonly exportContractService: ExportContractService,
    private readonly exportContractProjectService: ExportContractProjectService,
    private readonly exportAppendixService: ExportAppendixService,
    private readonly exportSupportingAppendixService: ExportSupportingAppendixService,
    private readonly exportAppendixProjectService: ExportAppendixProjectService,
    private readonly exportSupportingAppendixProjectService: ExportSupportingAppendixProjectService,
    private readonly contractNumberService: ContractNumberService,
    private readonly contractNumberProjectService: ContractNumberProjectService,
    private readonly approveContractsService: ApproveContractsService,
    private readonly contractProjectService: ProjectContractService,
    private readonly approveContractsProjectsService: ApproveContractsProjectsService,
  ) {}

  // Thống kê lớp mời theo giảng viên
  @Get('visiting-lecturer-class-statistics')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.VISITING_LECTURER_CLASS_STATISTICS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.VISITING_LECTURER_CLASS_STATISTICS.value)
  getVisitingLecturerClassStatistics(@Query() queryDto: VistingLecturerClassStatisticsDto) {
    return this.contractService.getVisitingLecturerClassStatistics(queryDto);
  }

  // Thống kê đồ án mời theo giảng viên
  @Get('visiting-lecturer-project-statistics')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.VISITING_LECTURER_PROJECT_STATISTICS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.VISITING_LECTURER_PROJECT_STATISTICS.value)
  getVisitingLecturerProjectStatistics(@Query() queryDto: VistingLecturerProjectStatisticsDto) {
    return this.contractProjectService.getVisitingLecturerProjectStatistics(queryDto);
  }

  // Chuyển quy chuẩn sang hợp đồng
  @Post('convert-standards-to-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.CONVERT_STANDARD_TO_CONTRACT.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.CONVERT_STANDARD_TO_CONTRACT.value)
  convertStandardToContract(@Body() body: ConvertStandardToContractDto) {
    return this.contractService.convertStandardToContract(body);
  }

  // Chuyển đồ án sang hợp đồng
  @Post('convert-projects-to-contracts')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.CONVERT_PROJECT_TO_CONTRACT.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.CONVERT_PROJECT_TO_CONTRACT.value)
  convertProjectToContract(@Body() body: ConvertProjectToContractDto) {
    return this.contractProjectService.convertProjectToContract(body);
  }

  // Hợp đồng mời giảng dự kiến
  @Get('expected-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.EXPECTED_LIST.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.EXPECTED_LIST.value)
  getExpectedContract(
    @Query() queryDto: ExpectedStandardContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.getExpectedStandardContract(queryDto, permission, isAdmin);
  }

  // Hợp đồng đồ án mời giảng dự kiến
  @Get('expected-contracts-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.EXPECTED_LIST.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.EXPECTED_LIST.value)
  getExpectedProjectContract(
    @Query() queryDto: ExpectedProjectContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractProjectService.getExpectedProjectContract(queryDto, permission, isAdmin);
  }

  // DS hợp đồng mời giảng chờ duyệt
  @Get('to-approve-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.TO_APPROVE_LIST.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.TO_APPROVE_LIST.value)
  getContractToApprove(@Query() queryDto: StandardContractToApproveDto) {
    return this.contractService.getContractToApprove(queryDto);
  }

  // DS hợp đồng đồ án mời giảng chờ duyệt
  @Get('to-approve-contracts-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.TO_APPROVE_LIST.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.TO_APPROVE_LIST.value)
  getProjectContractToApprove(@Query() queryDto: ProjectContractToApproveDto) {
    return this.contractProjectService.getProjectContractToApprove(queryDto);
  }

  // Tài chính duyệt hợp đồng mời giảng
  @Post('office-batch-approve')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.BATCH_APPROVE.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.BATCH_APPROVE.value)
  batchApproveContracts(@Body() batchApproveDto: BatchApproveDto) {
    return this.approveContractsService.batchApproveContracts(batchApproveDto);
  }

  // Tài chính duyệt hợp đồng đồ án mời giảng
  @Post('project-office-batch-approve')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.BATCH_APPROVE.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.BATCH_APPROVE.value)
  batchApproveProjectContracts(@Body() batchApproveDto: BatchApproveProjectDto) {
    return this.approveContractsProjectsService.batchApproveContracts(batchApproveDto);
  }

  @Get('preview-contract-numbers')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.PREVIEW_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.PREVIEW_CONTRACT_NUMBERS.value)
  previewContractNumbers(
    @Query() queryDto: PreviewContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractNumberService.previewContractNumbers(queryDto, permission, isAdmin);
  }

  @Post('create-contract-numbers')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.CREATE_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.CREATE_CONTRACT_NUMBERS.value)
  createContractNumbers(
    @Body() createDto: CreateContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractNumberService.createContractNumbers(createDto, permission, isAdmin);
  }

  @Get('preview-contract-numbers-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.PREVIEW_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.PREVIEW_CONTRACT_NUMBERS.value)
  previewProjectContractNumbers(@Query() queryDto: PreviewProjectContractNumberDto) {
    return this.contractNumberProjectService.previewProjectContractNumbers(queryDto);
  }

  @Post('create-contract-numbers-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.CREATE_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.CREATE_CONTRACT_NUMBERS.value)
  createProjectContractNumbers(@Body() createDto: CreateProjectContractNumberDto) {
    return this.contractNumberProjectService.createProjectContractNumbers(createDto);
  }

  @Get('contract-form')
  @ApiOperation({ summary: PERMISSIONS.CONTRACT_FORM.LIST.description })
  @Permissions(PERMISSIONS.CONTRACT_FORM.LIST.value)
  getContractForm() {
    return this.contractFormService.getAllContractForm();
  }

  @Post('upload-contract-form')
  @ApiOperation({ summary: PERMISSIONS.CONTRACT_FORM.UPLOAD.description })
  @Permissions(PERMISSIONS.CONTRACT_FORM.UPLOAD.value)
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
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  uploadContractForm(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), new WordFileValidator()],
      }),
    )
    file: Express.Multer.File,
    @Body() uploadContractFormDto: UploadContractFormDto,
  ) {
    if (!file) {
      throw new BadRequestException('Không có file nào được upload');
    }

    return this.contractFormService.uploadContractForm(uploadContractFormDto.educationSystemId, file);
  }

  // MARK: Callback from OnlyOffice
  @Public()
  @HttpCode(200)
  @Post('callback')
  async handleCallback(@Body() body: any, @Headers() headers: Headers) {
    console.log('body', body);
    console.log('headers', headers);
    // Status 2: Tài liệu đã được chỉnh sửa và sẵn sàng để lưu
    // (Người dùng đã đóng trình soạn thảo)
    if (body.status === 2 || body.status === 6) {
      if (!body.url) {
        throw new Error('Callback status 2 nhưng không có URL file');
      }
      try {
        // ⚠️ QUAN TRỌNG:
        // key có dạng 'document_<educationalSystemId>_<objectName>'
        const key = body.key.split('_');
        const objectName = key[2];

        // Gọi service để tải file từ URL và thay thế trên MinIO
        await this.contractFormService.replaceFileFromUrl(objectName, body.url);

        // Trả về { "error": 0 } để báo cho OnlyOffice là đã lưu thành công
        return { error: 0 };
      } catch (error) {
        // Báo cho OnlyOffice biết đã có lỗi xảy ra
        return {
          error: 1,
          message: 'Lỗi khi lưu file vui lòng tải file xuống rồi upload lên để cập nhật',
        };
      }
    }

    // Đối với các status khác (ví dụ: 1 - đang sửa, 4 - đóng không thay đổi)
    // Chúng ta không cần làm gì, chỉ cần báo cho OnlyOffice là đã nhận.
    return { error: 0 };
  }

  @Get('export-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.EXPORT_CONTRACTS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.EXPORT_CONTRACTS.value)
  async exportContracts(
    @Query() queryDto: ExportContractsDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { archive, yearCode, semester, facultyDepartment, educationalSystem } =
      await this.exportContractService.generateContractsZipRefactored(queryDto, permission, isAdmin);

    if (!archive) {
      throw new BadRequestException('Không thể tạo file xuất hợp đồng');
    }

    const fileName =
      sanitizeFilename(
        `HopDong_GiangDay_${semester}_${yearCode}_${facultyDepartment || 'TatCaKhoa'}_${educationalSystem || 'TatCaHe'}`,
      ) + '.zip';

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
    });

    archive.pipe(res);
    await archive.finalize();
  }

  @Get('preview-contract')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.PREVIEW_CONTRACT.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.PREVIEW_CONTRACT.value)
  async previewContracts(
    @Query() queryDto: PreviewContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.exportContractService.generateAndUploadContractForLecturer(queryDto, permission, isAdmin);
  }

  @Get('preview-contract-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.PREVIEW_CONTRACT.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.PREVIEW_CONTRACT.value)
  async previewProjectContracts(
    @Query() queryDto: PreviewContractProjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.exportContractProjectService.generateAndUploadContractForLecturer(queryDto, permission, isAdmin);
  }

  @Get('export-appendix')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.EXPORT_APPENDIX.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.EXPORT_APPENDIX.value)
  async exportAppendix(
    @Query() dto: ExportAppendixDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { buffer, filename } = await this.exportAppendixService.exportAppendix(dto, permission, isAdmin);

    const stream = Readable.from(buffer);

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': buffer.length,
    });

    stream.pipe(res);
  }

  @Get('export-supporting-appendix')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.EXPORT_SUPPORTING_APPENDIX.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.EXPORT_SUPPORTING_APPENDIX.value)
  async exportSupportingAppendix(
    @Query() queryDto: ExportSupportingAppendixDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    try {
      const { archive, filename, metadata } = await this.exportSupportingAppendixService.exportSupportingAppendix(
        queryDto,
        permission,
        isAdmin,
      );

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      res.setHeader('X-Total-Files', metadata.totalFiles.toString());
      res.setHeader('X-Total-Lecturers', metadata.totalLecturers.toString());
      res.setHeader('X-File-Size', metadata.size.toString());

      archive.pipe(res);
      archive.finalize();
    } catch {
      throw new BadRequestException('Không thể xuất phụ lục minh chứng giảng viên mời');
    }
  }

  @Get('export-contracts-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.EXPORT_CONTRACTS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.EXPORT_CONTRACTS.value)
  async exportProjectContracts(
    @Query() queryDto: ExportProjectContractsDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { archive, yearCode, projectBatchName, facultyDepartment, educationalSystem } =
      await this.exportContractProjectService.generateContractsZipRefactored(queryDto, permission, isAdmin);

    if (!archive) {
      throw new BadRequestException('Không thể tạo file xuất hợp đồng đồ án');
    }

    const fileName =
      sanitizeFilename(
        `HopDong_DoAn_${projectBatchName || 'TatCaDot'}_${yearCode}_${facultyDepartment || 'TatCaKhoa'}_${educationalSystem || 'TatCaHe'}`,
      ) + '.zip';

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
    });

    archive.pipe(res);
    await archive.finalize();
  }

  @Get('export-appendix-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.EXPORT_APPENDIX.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.EXPORT_APPENDIX.value)
  async exportAppendixProject(
    @Query() dto: ExportAppendixProjectDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { buffer, filename } = await this.exportAppendixProjectService.exportAppendixProject(
      dto,
      permission,
      isAdmin,
    );

    const stream = Readable.from(buffer);

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': buffer.length,
    });

    stream.pipe(res);
  }

  @Get('export-supporting-appendix-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.EXPORT_SUPPORTING_APPENDIX.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.EXPORT_SUPPORTING_APPENDIX.value)
  async exportSupportingAppendixProject(
    @Query() queryDto: ExportSupportingAppendixProjectDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { archive, filename, metadata } = await this.exportSupportingAppendixProjectService.exportSupportingAppendix(
      queryDto,
      permission,
      isAdmin,
    );

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.setHeader('X-Total-Files', metadata.totalFiles.toString());
    res.setHeader('X-Total-Lecturers', metadata.totalLecturers.toString());
    res.setHeader('X-File-Size', metadata.size.toString());

    archive.pipe(res);
    await archive.finalize();
  }

  @Post('save-standard-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.SAVE_CONTRACTS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.SAVE_CONTRACTS.value)
  async saveStandardContracts(@Query() queryDto: SaveStandardContractsDto) {
    return this.exportContractService.saveContractsToMinio(queryDto.academicYearId, queryDto.semesterId);
  }

  @Post('save-project-contracts')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.SAVE_CONTRACTS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.SAVE_CONTRACTS.value)
  async saveProjectContracts(@Query() queryDto: SaveProjectContractsDto) {
    return this.exportContractProjectService.saveContractsToMinio(queryDto.academicYearId, queryDto.projectBatchId);
  }
}
