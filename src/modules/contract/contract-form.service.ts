import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { ExcelService } from 'src/shared/services/excel.service';
import { TaxService } from 'src/shared/services/tax.service';
import { generateFileName, sanitizeFilename } from 'src/shared/utils/utils';
import { DataSource, Repository } from 'typeorm';
import { MinioService } from '../../shared/services/minio.service';
import { FileUploadResponseDto } from '../files/files.dto';
import { ExportContractsDto, PreviewContractDto } from '../visiting-lecturer/visiting-lecturer.dto';
import { ExportContractDataType } from '../../shared/types/ExportContractDataType';
import { DocxtemplateService } from '../../shared/services/docxtemplate.service';

@Injectable()
export class ContractFormService {
  private readonly logger = new Logger(ContractFormService.name);
  private readonly bucketName: string;
  private readonly bucketNameTemp: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    private readonly minioService: MinioService,
    private readonly dataSource: DataSource,
    private readonly taxService: TaxService,
    private readonly excelService: ExcelService,
    private readonly docxtemplateService: DocxtemplateService,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
  }

  async getAllContractForm() {
    try {
      return await this.educationalSystemRepository.find({
        select: {
          id: true,
          educationLevels: true,
          tuitions: true,
          contractForm: true,
          studentCategory: true,
        },
        order: {
          educationLevels: 'ASC',
          tuitions: 'ASC',
          studentCategory: 'DESC',
        },
      });
    } catch (error) {
      this.logger.error('❌ Lỗi khi lấy danh sách hợp đồng mẫu', error);
      throw new Error('Không thể lấy danh sách hợp đồng mẫu');
    }
  }

  async uploadContractForm(educationSystemId: string, file: Express.Multer.File) {
    const educationalSystem = await this.educationalSystemRepository.findOne({
      where: { id: educationSystemId },
    });

    if (!educationalSystem) {
      throw new NotFoundException('Hệ đào tạo không tồn tại');
    }

    try {
      const mimeType = file.mimetype;
      const buffer = file.buffer;
      const originalName = file.originalname;
      const fileName = generateFileName(originalName);
      const url = await this.minioService.upload(buffer, fileName, mimeType, originalName, this.bucketName);

      educationalSystem.contractForm = {
        originalName,
        fileName,
        url,
        size: buffer.length,
        mimeType,
        fileType: 'document',
        uploadedAt: new Date(),
      };

      await this.educationalSystemRepository.save(educationalSystem);
      return educationalSystem;
    } catch (error) {
      this.logger.error('❌ Lỗi khi tải lên hợp đồng mẫu', error);
      throw new BadRequestException('Không thể tải lên hợp đồng mẫu');
    }
  }

  async replaceFileFromUrl(objectName: string, fileUrl: string): Promise<void> {
    await this.minioService.replaceByFileUrl(objectName, fileUrl, this.bucketName);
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
      if (filters.semester) {
        semester = filters.semester;
      }
      if (filters.facultyDepartmentId) {
        facultyDepartment = contractsData[0].facultyDepartment?.name || '';
      }
      if (filters.educationalSystemId) {
        educationalSystem = `${contractsData[0].educationalSystems[0].educationLevels}_${contractsData[0].educationalSystems[0].tuitions}`;
      }

      await this.excelService.createAllSummaryExcel(archive, contractsData, filters, yearCode);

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
    const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, {
      ...filters,
      facultyDepartmentId: filters.facultyDepartmentId
        ? filters.facultyDepartmentId
        : !isAdmin
          ? permission.scope
          : undefined,
      withContractNumber: true,
      isPublished: true,
      isVisitingLecturerApproved: isPreview ? undefined : true,
    });

    const builder = isPreview
      ? newQueryBuilder
          .selectDetailLecturer()
          .withStandardsGroupByEducationalSystem()
          .withTotalStandardHoursInYear()
          .withMinOneStandard()
          .withTotalStandardHours()
          .withStartEndDate()
          .withAllTrainingApprovedStandards()
          .build()
      : newQueryBuilder
          .selectDetailLecturer()
          .withStandardsGroupByEducationalSystem()
          .withTotalStandardHoursInYear()
          .withMinOneStandard()
          .withTotalStandardHours()
          .withStartEndDate()
          .withAllOfficeApprovedStandards()
          .build();

    const contractsData: ExportContractDataType[] = await builder.getRawMany();

    if (!contractsData || contractsData.length === 0 || !Array.isArray(contractsData)) {
      throw new BadRequestException(
        'Không tìm thấy hợp đồng nào để xuất! Lỗi hoặc bạn không có quyền thực hiện hành động này.',
      );
    }

    const taxSetting = await this.taxService.getTaxSetting();

    const contractForms = new Map<string, Buffer>();
    const contractFiles = new Map<string, Buffer>();

    for (const contractData of contractsData) {
      for (const eduSystem of contractData.educationalSystems || []) {
        try {
          // --- Lấy contract form từ cache hoặc MinIO ---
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
            contractData,
            filters,
            eduSystem,
            taxSetting,
          );

          // Tạo tên file
          const fileName = `HopDong_${contractData.fullName}_${contractData.citizenId}.docx`;
          contractFiles.set(fileName, buffer);
        } catch (err) {
          this.logger.error(
            `Lỗi khi xử lý hợp đồng cho ${contractData.fullName} - hệ ${eduSystem.educationLevels}`,
            err,
          );
        }
      }
    }

    return {
      contractForms,
      contractFiles,
      contractsData,
    };
  }
}
