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
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { Readable } from 'stream';
import { ExpectedProjectContractDto, ProjectContractToApproveDto } from '../project/project.dto';
import { WordFileValidator } from '../standard/word-file.validator';
import { ContractToApproveDto, ExpectedContractDto } from '../visiting-lecturer/visiting-lecturer.dto';
import { ApproveContractsProjectsService } from './approve-contracts/approve-contracts-projects.service';
import { ApproveContractsService } from './approve-contracts/approve-contracts.service';
import { ContractProjectService } from './base/contract-project.service';
import { ContractService } from './base/contract.service';
import { ContractFormService } from './contract-form.service';
import { ContractNumberProjectService } from './contract-numbers/contract-number-project.service';
import { ContractNumberService } from './contract-numbers/contract-number.service';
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
  UploadContractFormDto,
} from './contract.dto';
import { ExportAppendixProjectService } from './export/project/export-appendix-project.service';
import { ExportContractProjectService } from './export/project/export-contract-project.service';
import { ExportSupportingAppendixProjectService } from './export/project/export-supporting-appendix-project.service';
import { ExportAppendixService } from './export/visiting-lecturer/export-appendix.service';
import { ExportContractService } from './export/visiting-lecturer/export-contract.service';
import { ExportSupportingAppendixService } from './export/visiting-lecturer/export-supporting-appendix.service';

@ApiTags('Hợp đồng')
@Controller('contract')
export class ContractController {
  constructor(
    private readonly contractService: ContractService,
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
    private readonly contractProjectService: ContractProjectService,
    private readonly approveContractsProjectsService: ApproveContractsProjectsService,
  ) {}

  @Get('expected-contracts')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng dự kiến' })
  getExpectedContract(
    @Query() queryDto: ExpectedContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.getExpectedContractRefactored(queryDto, permission, isAdmin);
  }

  @Get('to-approve-contracts')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng cần phê duyệt' })
  getContractToApprove(
    @Query() queryDto: ContractToApproveDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractService.getContractToApproveRefactored(queryDto, permission, isAdmin);
  }

  @Get('expected-contracts-project')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng đồ án dự kiến' })
  getExpectedProjectContract(@Query() queryDto: ExpectedProjectContractDto) {
    return this.contractProjectService.getExpectedProjectContract(queryDto);
  }

  @Get('to-approve-contracts-project')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng đồ án cần phê duyệt' })
  getProjectContractToApprove(@Query() queryDto: ProjectContractToApproveDto) {
    return this.contractProjectService.getProjectContractToApprove(queryDto);
  }

  @Post('office-batch-approve')
  @ApiOperation({ summary: 'Duyệt hàng loạt hợp đồng giảng viên mời' })
  batchApproveContracts(@Body() batchApproveDto: BatchApproveDto) {
    return this.approveContractsService.batchApproveContracts(batchApproveDto);
  }

  @Post('project-office-batch-approve')
  @ApiOperation({ summary: 'Duyệt hàng loạt hợp đồng đồ án' })
  batchApproveProjectContracts(@Body() batchApproveDto: BatchApproveProjectDto) {
    return this.approveContractsProjectsService.batchApproveContracts(batchApproveDto);
  }

  @Get('preview-contract-numbers')
  @ApiOperation({ summary: 'Xem trước số hợp đồng và số thanh lý' })
  previewContractNumbers(
    @Query() queryDto: PreviewContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractNumberService.previewContractNumbers(queryDto, permission, isAdmin);
  }

  @Post('create-contract-numbers')
  @ApiOperation({ summary: 'Tạo số hợp đồng và số thanh lý' })
  createContractNumbers(
    @Body() createDto: CreateContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractNumberService.createContractNumbers(createDto, permission, isAdmin);
  }

  @Get('preview-contract-numbers-project')
  @ApiOperation({ summary: 'Xem trước số hợp đồng và số thanh lý cho đồ án' })
  previewProjectContractNumbers(@Query() queryDto: PreviewProjectContractNumberDto) {
    return this.contractNumberProjectService.previewProjectContractNumbers(queryDto);
  }

  @Post('create-contract-numbers-project')
  @ApiOperation({ summary: 'Tạo số hợp đồng và số thanh lý cho đồ án' })
  createProjectContractNumbers(@Body() createDto: CreateProjectContractNumberDto) {
    return this.contractNumberProjectService.createProjectContractNumbers(createDto);
  }

  @Get('contract-form')
  @ApiOperation({ summary: 'Lấy danh sách hợp đồng mẫu' })
  getContractForm() {
    return this.contractFormService.getAllContractForm();
  }

  @Post('upload-contract-form')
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
      try {
        if (!body.url) {
          throw new Error('Callback status 2 nhưng không có URL file');
        }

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
  @ApiOperation({ summary: 'Xuất hợp đồng mời giảng' })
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
  @ApiOperation({ summary: 'Xem trước hợp đồng mời giảng' })
  async previewContracts(
    @Query() queryDto: PreviewContractDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.exportContractService.generateAndUploadContractForLecturer(queryDto, permission, isAdmin);
  }

  @Get('export-appendix')
  @ApiOperation({ summary: 'Export phụ lục hợp đồng giảng viên mời' })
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
  @ApiOperation({
    summary: 'Xuất Supporting Appendix - Phụ lục minh chứng giảng viên mời',
  })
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
  @ApiOperation({ summary: 'Xuất hợp đồng đồ án' })
  async exportProjectContracts(
    @Query() queryDto: ExportProjectContractsDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { archive, yearCode, projectBatch, facultyDepartment, educationalSystem } =
      await this.exportContractProjectService.generateContractsZipRefactored(queryDto, permission, isAdmin);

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

  @Get('preview-contracts-project')
  @ApiOperation({ summary: 'Xem trước hợp đồng đồ án' })
  async previewProjectContracts(
    @Query() queryDto: PreviewContractProjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.exportContractProjectService.generateAndUploadContractForLecturerRefactored(
      queryDto,
      permission,
      isAdmin,
    );
  }

  @Get('export-appendix-project')
  @ApiOperation({
    summary: 'Xuất phụ lục hợp đồng đồ án',
    description:
      'Xuất phụ lục hợp đồng đồ án cho giảng viên mời. ' +
      'Số tiết: Đại học = 25 tiết, Cao học = 35 tiết. ' +
      'Nếu có 2 GVHD: GVHD 1 nhận 60%, GVHD 2 nhận 40%.',
  })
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

    // Set response headers
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': buffer.length,
    });

    // Send response
    stream.pipe(res);
  }

  @Get('export-supporting-appendix-project')
  @ApiOperation({
    summary: 'Xuất Supporting Appendix - Phụ lục minh chứng đồ án',
    description: 'Xuất phụ lục minh chứng (file hồ sơ) của giảng viên mời hướng dẫn đồ án.',
  })
  async exportSupportingAppendixProject(
    @Query() queryDto: ExportSupportingAppendixProjectDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    try {
      const { archive, filename, metadata } =
        await this.exportSupportingAppendixProjectService.exportSupportingAppendix(queryDto, permission, isAdmin);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      res.setHeader('X-Total-Files', metadata.totalFiles.toString());
      res.setHeader('X-Total-Lecturers', metadata.totalLecturers.toString());
      res.setHeader('X-File-Size', metadata.size.toString());

      archive.pipe(res);
      archive.finalize();
    } catch {
      throw new BadRequestException('Không thể xuất phụ lục minh chứng đồ án');
    }
  }
}
