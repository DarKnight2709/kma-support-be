import { BadRequestException, Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Response } from 'express';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { Readable } from 'stream';
import { ApproveContractsProjectsService } from '../approve-contracts/approve-contracts-projects.service';
import { ProjectContractService } from '../base/project-contract.service';
import { ContractNumberProjectService } from '../contract-numbers/contract-number-project.service';
import {
  BatchApproveProjectDto,
  CreateProjectContractNumberDto,
  ExportAppendixProjectDto,
  ExportProjectContractsDto,
  ExportSupportingAppendixProjectDto,
  PreviewContractProjectDto,
  PreviewProjectContractNumberDto,
  SaveProjectContractsDto,
} from '../contract.dto';
import {
  ConvertProjectToContractDto,
  ExpectedProjectContractDto,
  ProjectContractToApproveDto,
  VistingLecturerProjectStatisticsDto,
} from '../dtos/project-contract.dto';
import { ExportAppendixProjectService } from '../export/project/export-appendix-project.service';
import { ExportContractProjectService } from '../export/project/export-contract-project.service';
import { ExportSupportingAppendixProjectService } from '../export/project/export-supporting-appendix-project.service';

@Controller('contract')
export class ProjectContractController {
  constructor(
    private readonly contractProjectService: ProjectContractService,
    private readonly exportContractProjectService: ExportContractProjectService,
    private readonly exportAppendixProjectService: ExportAppendixProjectService,
    private readonly exportSupportingAppendixProjectService: ExportSupportingAppendixProjectService,
    private readonly contractNumberProjectService: ContractNumberProjectService,
    private readonly approveContractsProjectsService: ApproveContractsProjectsService,
  ) {}

  // Thống kê đồ án mời theo giảng viên
  @Get('visiting-lecturer-project-statistics')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.VISITING_LECTURER_PROJECT_STATISTICS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.VISITING_LECTURER_PROJECT_STATISTICS.value)
  getVisitingLecturerProjectStatistics(@Query() queryDto: VistingLecturerProjectStatisticsDto) {
    return this.contractProjectService.getVisitingLecturerProjectStatistics(queryDto);
  }

  // Chuyển đồ án sang hợp đồng
  @Post('convert-projects-to-contracts')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.CONVERT_PROJECT_TO_CONTRACT.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.CONVERT_PROJECT_TO_CONTRACT.value)
  convertProjectToContract(@Body() body: ConvertProjectToContractDto) {
    return this.contractProjectService.convertProjectToContract(body);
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

  // DS hợp đồng đồ án mời giảng chờ duyệt
  @Get('to-approve-contracts-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.TO_APPROVE_LIST.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.TO_APPROVE_LIST.value)
  getProjectContractToApprove(@Query() queryDto: ProjectContractToApproveDto) {
    return this.contractProjectService.getProjectContractToApprove(queryDto);
  }

  // Tài chính duyệt hợp đồng đồ án mời giảng
  @Post('project-office-batch-approve')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.BATCH_APPROVE.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.BATCH_APPROVE.value)
  batchApproveProjectContracts(@Body() batchApproveDto: BatchApproveProjectDto) {
    return this.approveContractsProjectsService.batchApproveContracts(batchApproveDto);
  }

  // Xem trước số hợp đồng đồ án mời giảng
  @Get('preview-contract-numbers-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.CREATE_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.CREATE_CONTRACT_NUMBERS.value)
  previewProjectContractNumbers(@Query() queryDto: PreviewProjectContractNumberDto) {
    return this.contractNumberProjectService.previewProjectContractNumbers(queryDto);
  }

  // Tạo số hợp đồng đồ án mời giảng
  @Post('create-contract-numbers-project')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.CREATE_CONTRACT_NUMBERS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.CREATE_CONTRACT_NUMBERS.value)
  createProjectContractNumbers(@Body() createDto: CreateProjectContractNumberDto) {
    return this.contractNumberProjectService.createProjectContractNumbers(createDto);
  }

  // Xem trước hợp đồng đồ án mời giảng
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

  // Xuất hợp đồng đồ án mời giảng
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

  // Xuất phụ lục hợp đồng đồ án giảng viên mời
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

  // Xuất phụ lục minh chứng đồ án giảng viên mời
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

  // Lưu hợp đồng đồ án mời giảng vào MinIO (các hợp đồng đã được tài chính duyệt)
  @Post('save-project-contracts')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_CONTRACT.SAVE_CONTRACTS.description })
  @Permissions(PERMISSIONS.PROJECT_CONTRACT.SAVE_CONTRACTS.value)
  async saveProjectContracts(@Query() queryDto: SaveProjectContractsDto) {
    return this.exportContractProjectService.saveContractsToMinio(queryDto.academicYearId, queryDto.projectBatchId);
  }
}
