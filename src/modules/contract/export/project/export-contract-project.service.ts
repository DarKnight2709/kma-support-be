import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { FileUploadResponseDto } from 'src/modules/files/files.dto';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { ConfigService } from 'src/shared/services/config.service';
import { DocxtemplateService } from 'src/modules/contract/docxtemplate.service';
import { ExcelService } from 'src/modules/contract/export/base-service/excel.service';
import { MinioService } from 'src/shared/services/minio.service';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { DataSource, Repository } from 'typeorm';
import { ExportProjectContractsDto, PreviewContractProjectDto } from '../../contract.dto';

@Injectable()
export class ExportContractProjectService {
  private readonly logger = new Logger(ExportContractProjectService.name);
  private readonly bucketName: string;
  private readonly bucketNameTemp: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly excelService: ExcelService,
    private readonly docxtemplateService: DocxtemplateService,
    private readonly minioService: MinioService,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
  }

  async generateContractsZipRefactored(
    filters: ExportProjectContractsDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (filters.facultyDepartmentId && !isAdmin && !permission.scope.includes(filters.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    try {
      const { contractFiles, contractsData } = await this.generateContractFiles(filters, isAdmin, permission, false);

      // Tạo stream zip để trả về
      const archive = archiver('zip', {
        zlib: { level: 9 },
      });

      // Xử lý lỗi cho stream của archiver
      archive.on('error', (err) => {
        throw new BadRequestException(err.message);
      });

      for (const contractFile of contractFiles.entries()) {
        archive.append(contractFile[1], { name: contractFile[0] });
      }

      // Trả về thêm thông tin về năm học kì học, khoa, hệ đào tạo
      let yearCode = '';
      let projectBatchName = '';
      let facultyDepartment = '';
      let educationalSystem = '';

      if (filters.academicYearId) {
        const academicYear = await this.academicYearRepository.findOne({
          where: { id: filters.academicYearId },
        });
        if (academicYear) {
          yearCode = academicYear.yearCode;
        }
      }
      if (filters.projectBatchId) {
        const batch = await this.projectBatchRepository.findOne({
          where: { id: filters.projectBatchId },
        });
        if (batch) {
          projectBatchName = batch.name;
        }
      }
      if (filters.facultyDepartmentId) {
        facultyDepartment = contractsData[0].facultyDepartment?.name || '';
      }
      if (filters.educationalSystemId) {
        educationalSystem = `${contractsData[0].educationalSystem?.educationLevels}_${contractsData[0].educationalSystem?.tuitions}`;
      }

      await this.excelService.createAllSummaryExcel(
        archive,
        contractsData,
        filters,
        yearCode,
        undefined,
        projectBatchName,
      );

      return {
        archive,
        yearCode,
        projectBatchName,
        facultyDepartment,
        educationalSystem,
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khi tạo xuất hợp đồng:', error);
      throw new BadRequestException('Không thể tạo xuất hợp đồng');
    }
  }

  /**
   * Tạo hợp đồng của 1 giảng viên rồi upload lên MinIO
   */
  async generateAndUploadContractForLecturer(
    filters: PreviewContractProjectDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<FileUploadResponseDto> {
    const { contractFiles, contractsData } = await this.generateContractFiles(filters, isAdmin, permission, true);

    if (!contractsData || contractsData.length === 0 || !Array.isArray(contractsData)) {
      throw new BadRequestException('Không tìm thấy hợp đồng nào để xuất');
    }
    try {
      const entries = [...contractFiles.entries()];
      const [fileName, fileBuffer] = entries[0];

      const sanitizedFileName = sanitizeFilename(fileName + Date.now());

      const uploadResponse = await this.minioService.upload(
        fileBuffer,
        sanitizedFileName,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sanitizedFileName,
        this.bucketNameTemp,
      );

      return {
        fileName: uploadResponse,
        url: uploadResponse,
        fileType: 'document',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        originalName: fileName,
        size: fileBuffer.length,
        uploadedAt: new Date(),
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khi tạo xuất hợp đồng:', error);
      throw new BadRequestException('Không thể tạo xuất hợp đồng! Lỗi hoặc bạn không có quyền thực hiện hành động này');
    }
  }

  private async generateContractFiles(
    filters: ExportProjectContractsDto,
    isAdmin: boolean,
    permission: CurrentPermissionType,
    isPreview: boolean = false,
  ) {
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: contractsData } = await service.queryWithProjects(
      {
        ...filters,
        facultyDepartmentId: filters.facultyDepartmentId
          ? filters.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
        isProjectPublished: true,
        isVisitingLecturerApproved: isPreview ? undefined : true,
      },
      {
        includeDetailFields: true,
        groupBy: 'educationalSystem',
        includeTotalHoursInYear: true,
        includeStartEndDate: true,
        includeContractNumbers: true,
        onlyTrainingApproved: isPreview ? true : undefined,
        onlyOfficeApproved: isPreview ? undefined : true,
      },
    );

    if (!contractsData || contractsData.length === 0 || !Array.isArray(contractsData)) {
      throw new BadRequestException(
        'Không tìm thấy hợp đồng nào để xuất! Lỗi hoặc bạn không có quyền thực hiện hành động này.',
      );
    }

    const contractForms = new Map<string, Buffer>();
    const contractFiles = new Map<string, Buffer>();

    let projectBatchName = '';
    if ('projectBatchId' in filters && filters.projectBatchId) {
      const batch = await this.projectBatchRepository.findOne({ where: { id: filters.projectBatchId } });
      if (batch) {
        projectBatchName = batch.name;
      }
    }

    for (const contractData of contractsData) {
      const eduSystem = contractData.educationalSystem;
      if (!eduSystem) continue;
      try {
        let templateBuffer = contractForms.get(eduSystem.contractForm.fileName) || null;

        if (!templateBuffer) {
          templateBuffer = await this.minioService.getFile(eduSystem.contractForm.fileName, this.bucketName);
          if (!templateBuffer) {
            this.logger.warn(`Không thể tải contract form từ MinIO: ${eduSystem.contractForm.fileName}`);
            continue;
          }
          contractForms.set(eduSystem.contractForm.fileName, templateBuffer);
        }

        const buffer = await this.docxtemplateService.assignData(templateBuffer, contractData, filters, eduSystem, {
          projectBatchName,
        });

        const fileName = `HopDong_DoAn_${contractData.fullName}_${contractData.citizenId}.docx`;
        contractFiles.set(fileName, buffer);
      } catch (err) {
        this.logger.error(`Lỗi khi xử lý hợp đồng cho ${contractData.fullName} - hệ ${eduSystem.educationLevels}`, err);
      }
    }

    return {
      contractForms,
      contractFiles,
      contractsData,
    };
  }
}
