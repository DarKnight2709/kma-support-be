import { BadRequestException, Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Response } from 'express';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { Readable } from 'stream';
import { ApproveContractsService } from '../approve-contracts/approve-contracts.service';
import { StandardContractService } from '../base/standard-contract.service';
import { ContractNumberService } from '../contract-numbers/contract-number-standard.service';
import {
  BatchApproveDto,
  CreateContractNumberDto,
  ExportAppendixDto,
  ExportContractsDto,
  ExportSupportingAppendixDto,
  PreviewContractDto,
  PreviewContractNumberDto,
  SaveStandardContractsDto,
} from '../contract.dto';
import {
  ConvertStandardToContractDto,
  ExpectedStandardContractDto,
  StandardContractToApproveDto,
  VistingLecturerClassStatisticsDto,
} from '../dtos/standard-contract.dto';
import { ExportAppendixService } from '../export/standard/export-appendix.service';
import { ExportContractService } from '../export/standard/export-contract.service';
import { ExportSupportingAppendixService } from '../export/standard/export-supporting-appendix.service';

@Controller('contract')
export class StandardContractController {
  constructor(
    private readonly contractService: StandardContractService,
    private readonly exportContractService: ExportContractService,
    private readonly exportAppendixService: ExportAppendixService,
    private readonly exportSupportingAppendixService: ExportSupportingAppendixService,
    private readonly contractNumberService: ContractNumberService,
    private readonly approveContractsService: ApproveContractsService,
  ) {}

  // Thống kê lớp mời theo giảng viên
  @Get('visiting-lecturer-class-statistics')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.VISITING_LECTURER_CLASS_STATISTICS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.VISITING_LECTURER_CLASS_STATISTICS.value)
  getVisitingLecturerClassStatistics(@Query() queryDto: VistingLecturerClassStatisticsDto) {
    return this.contractService.getVisitingLecturerClassStatistics(queryDto);
  }

  // Chuyển quy chuẩn sang hợp đồng
  @Post('convert-standards-to-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.CONVERT_STANDARD_TO_CONTRACT.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.CONVERT_STANDARD_TO_CONTRACT.value)
  convertStandardToContract(@Body() body: ConvertStandardToContractDto) {
    return this.contractService.convertStandardToContract(body);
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

  // DS hợp đồng mời giảng chờ duyệt
  @Get('to-approve-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.TO_APPROVE_LIST.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.TO_APPROVE_LIST.value)
  getContractToApprove(@Query() queryDto: StandardContractToApproveDto) {
    return this.contractService.getContractToApprove(queryDto);
  }

  // Tài chính duyệt hợp đồng mời giảng
  @Post('office-batch-approve')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.BATCH_APPROVE.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.BATCH_APPROVE.value)
  batchApproveContracts(@Body() batchApproveDto: BatchApproveDto) {
    return this.approveContractsService.batchApproveContracts(batchApproveDto);
  }

  // Xem trước số hợp đồng mời giảng
  @Get('preview-contract-numbers')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.CREATE_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.CREATE_CONTRACT_NUMBERS.value)
  previewContractNumbers(
    @Query() queryDto: PreviewContractNumberDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.contractNumberService.previewContractNumbers(queryDto, permission, isAdmin);
  }

  // Tạo số hợp đồng mời giảng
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

  // Xuất phụ lục hợp đồng giảng viên mời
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

  // Xuất hợp đồng mời giảng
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

  // Xem trước hợp đồng đồ án mời giảng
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

  // Xuất phụ lục hợp đồng giảng viên mời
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

  // Lưu hợp đồng mời giảng vào MinIO (các hợp đồng đã được tài chính duyệt)
  @Post('save-standard-contracts')
  @ApiOperation({ summary: PERMISSIONS.STANDARD_CONTRACT.SAVE_CONTRACTS.description })
  @Permissions(PERMISSIONS.STANDARD_CONTRACT.SAVE_CONTRACTS.value)
  async saveStandardContracts(@Query() queryDto: SaveStandardContractsDto) {
    return this.exportContractService.saveContractsToMinio(queryDto.academicYearId, queryDto.semesterId);
  }
}
