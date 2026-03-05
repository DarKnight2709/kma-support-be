import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FileUploadResponseDto } from 'src/modules/files/files.dto';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { ConfigService } from 'src/shared/services/config.service';
import { DocxtemplateService } from 'src/shared/services/docxtemplate.service';
import { ExcelService } from 'src/shared/services/excel.service';
import { MinioService } from 'src/shared/services/minio.service';
import { sanitizeFilename } from 'src/shared/utils/utils';
import { DataSource, Repository } from 'typeorm';
import { SemesterEntity } from '../../../../database/entities/semester.entity';
import { extractSemesterIds } from '../../../../shared/utils/extractSemesterIds';
import { ExportContractsDto, PreviewContractDto } from '../../contract.dto';

@Injectable()
export class ExportContractService {
  private readonly logger = new Logger(ExportContractService.name);
  private readonly bucketName: string;
  private readonly bucketNameTemp: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly minioService: MinioService,
    private readonly dataSource: DataSource,
    private readonly excelService: ExcelService,
    private readonly docxtemplateService: DocxtemplateService,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
  }
  async generateContractsZipRefactored(
    filters: ExportContractsDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (filters.facultyDepartmentId && !isAdmin && !permission.scope.includes(filters.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    try {
      const contractFilesResult = await this.generateContractFiles(filters, isAdmin, permission, false);
      let contractsData = contractFilesResult.contractsData;
      const contractFiles = contractFilesResult.contractFiles;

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
      let semester = '';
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
      if (filters.semesterId) {
        const s = await this.semesterRepository.findOne({
          where: { id: filters.semesterId },
        });
        if (s) {
          semester = s.name;
          contractsData = contractsData.map((c) => ({ ...c, semester: s }));
        }
      }
      if (filters.facultyDepartmentId) {
        facultyDepartment = contractsData[0].facultyDepartment?.name || '';
      }
      if (filters.educationalSystemId) {
        educationalSystem = `${contractsData[0].educationalSystem?.educationLevels}_${contractsData[0].educationalSystem?.tuitions}`;
      }

      await this.excelService.createAllSummaryExcel(archive, contractsData, filters, yearCode, semester);

      return {
        archive,
        yearCode,
        semester,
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
    filters: PreviewContractDto,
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
    filters: ExportContractsDto,
    isAdmin: boolean,
    permission: CurrentPermissionType,
    isPreview: boolean = false,
  ) {
    const { semesterIds, semesters } = filters.semesterId
      ? await extractSemesterIds(filters.semesterId, this.dataSource)
      : { semesterIds: [], semesters: [] };
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: contractsData } = await service.queryWithStandards(
      {
        ...filters,
        semesterId: semesterIds,
        facultyDepartmentId: filters.facultyDepartmentId
          ? filters.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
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

        const buffer = await this.docxtemplateService.assignData(
          templateBuffer,
          { ...contractData, semester: semesters[0] },
          filters,
          eduSystem,
        );

        const fileName = `HopDong_${contractData.fullName}_${contractData.citizenId}.docx`;
        contractFiles.set(fileName, buffer);
      } catch (err) {
        this.logger.error(`Lỗi khi xử lý hợp đồng cho ${contractData.fullName} - hệ ${eduSystem.educationLevels}`, err);
      }
    }

    return {
      contractForms,
      contractFiles,
      contractsData,
      semester: semesters[0],
    };
  }
}
