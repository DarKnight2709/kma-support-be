import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import archiver from 'archiver';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { DocxtemplateService } from 'src/modules/contract/docxtemplate.service';
import { ExcelService } from 'src/modules/contract/export/base-service/excel.service';
import { FileUploadResponseDto } from 'src/modules/files/files.dto';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { ConfigService } from 'src/shared/services/config.service';
import { MinioService } from 'src/shared/services/minio.service';
import {
  cleanBankNameAndBranch,
  formatDate,
  formatMoney,
  getGenderTitle,
  numberToVietnameseWords,
  sanitizeFilename,
} from 'src/shared/utils/utils';
import { DataSource, FindOptionsWhere, In, Repository } from 'typeorm';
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
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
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
      const { contracts, contractsData, yearCode, projectBatchName, facultyDepartment, educationalSystem } =
        await this.getSavedContractsForExport(filters, permission, isAdmin);
      const archive = archiver('zip', {
        zlib: { level: 9 },
      });

      archive.on('error', (err) => {
        throw new BadRequestException(err.message);
      });

      for (const contract of contracts) {
        const objectKey = this.buildSavedContractObjectKey(contract);
        const buffer = await this.minioService.getFile(objectKey, this.bucketName);

        if (!buffer) {
          throw new NotFoundException(`Không tìm thấy file hợp đồng đồ án đã lưu: ${objectKey}`);
        }

        archive.append(buffer, { name: this.buildContractFileName(contract) });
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

  private async getSavedContractsForExport(
    filters: ExportProjectContractsDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (filters.facultyDepartmentId && !isAdmin && !permission.scope.includes(filters.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const where: FindOptionsWhere<ContractEntity> = {
      type: ContractType.PROJECT,
      isSaved: true,
      academicYearId: filters.academicYearId,
      projectBatchId: filters.projectBatchId,
      ...(filters.visitingLecturerId ? { visitingLecturerId: filters.visitingLecturerId } : {}),
      ...(filters.educationalSystemId ? { educationalSystemId: filters.educationalSystemId } : {}),
      ...(filters.facultyDepartmentId ? { facultyDepartmentId: filters.facultyDepartmentId } : {}),
    };

    if (!isAdmin && !filters.facultyDepartmentId) {
      where.facultyDepartmentId = In(permission.scope);
    }

    const contracts = await this.contractRepository.find({
      where,
      relations: {
        academicYear: true,
        projectBatch: true,
        educationalSystem: true,
        facultyDepartment: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (contracts.length === 0) {
      throw new BadRequestException('Không tìm thấy hợp đồng đồ án đã lưu để xuất');
    }

    const contractsData = contracts.map((contract) => this.mapContractToTemplateData(contract) as any);
    const firstContract = contracts[0];

    return {
      contracts,
      contractsData,
      yearCode: firstContract.academicYear?.yearCode || '',
      projectBatchName: firstContract.projectBatch?.name || '',
      facultyDepartment: filters.facultyDepartmentId ? firstContract.facultyDepartment?.name || '' : '',
      educationalSystem: filters.educationalSystemId
        ? `${firstContract.educationalSystem?.educationLevels || ''}_${firstContract.educationalSystem?.tuitions || ''}`
        : '',
    };
  }

  private mapContractToTemplateData(contract: ContractEntity) {
    const lecturer = contract.lecturer;

    return {
      ...lecturer,
      id: contract.visitingLecturerId,
      visitingLecturerId: contract.visitingLecturerId,
      facultyDepartment: contract.facultyDepartment,
      projectBatch: contract.projectBatch,
      startDate: contract.startDate,
      endDate: contract.endDate,
      educationalSystem: {
        ...contract.educationalSystem,
        money: Number(contract.lecturerInvitationMoney?.money || 0),
        totalStandardHours: Number(contract.standardHours || 0),
        gross: Number(contract.gross || 0),
        tax: Number(contract.tax || 0),
        net: Number(contract.net || 0),
        contractNumber: contract.contractNumber || undefined,
        liquidationNumber: contract.liquidationNumber || undefined,
      },
    };
  }

  async saveContractsToMinio(projectBatchId: string): Promise<{ saved: number }> {
    const contracts = await this.contractRepository.find({
      where: {
        type: ContractType.PROJECT,
        projectBatchId,
        isSaved: false,
      },
      relations: {
        academicYear: true,
        projectBatch: true,
        educationalSystem: true,
        facultyDepartment: true,
        approvalWorkflowInstance: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (contracts.length === 0) {
      throw new BadRequestException('Không tìm thấy hợp đồng đồ án nào để lưu');
    }

    const invalidContracts = contracts.filter((contract) => !contract.approvalWorkflowInstance?.fullyApproved);
    if (invalidContracts.length > 0) {
      throw new BadRequestException('Các hợp đồng đồ án chưa được tài chính duyệt toàn bộ. Không thể lưu hợp đồng!');
    }

    const filters = Object.assign(new ExportProjectContractsDto(), { projectBatchId });
    const templateCache = new Map<string, Buffer>();

    for (const contract of contracts) {
      const templateFileName = contract.educationalSystem?.contractForm?.fileName;
      if (!templateFileName) {
        throw new BadRequestException(`Hệ đào tạo của hợp đồng đồ án ${contract.id} chưa có mẫu hợp đồng`);
      }

      let templateBuffer = templateCache.get(templateFileName);
      if (!templateBuffer) {
        const downloadedTemplate = await this.minioService.getFile(templateFileName, this.bucketName);
        if (!downloadedTemplate) {
          throw new NotFoundException(`Không tìm thấy mẫu hợp đồng: ${templateFileName}`);
        }
        templateBuffer = downloadedTemplate;
        templateCache.set(templateFileName, templateBuffer);
      }

      const templateData = {
        Tại_đâu_xuất_hợp_đồng: filters.where || 'Học viện Kỹ thuật Mật mã',
        Ngày_bắt_đầu: formatDate(contract.startDate),
        Ngày_bắt_đầu_text: formatDate(contract.startDate, 'text'),
        Ngày_kết_thúc: formatDate(contract.endDate),
        Ngày_kết_thúc_text: formatDate(contract.endDate, 'text'),
        Số_hợp_đồng: contract.contractNumber || '                 ',
        Danh_xưng: getGenderTitle(contract.lecturer.gender),
        Họ_và_tên: contract.lecturer.fullName || '',
        Chức_vụ: contract.lecturer.position || '',
        Địa_chỉ_theo_CCCD: contract.lecturer.citizenIdAddress || '',
        CCCD: contract.lecturer.citizenId || '',
        Ngày_cấp: formatDate(contract.lecturer.citizenIdIssueDate),
        Nơi_cấp: contract.lecturer.citizenIdIssuePlace || '',
        Nơi_công_tác: contract.lecturer.workPlace || '',
        Mã_số_thuế: contract.lecturer.taxCode || '',
        Số_tài_khoản: contract.lecturer.bankAccount || '',
        Tại_ngân_hàng: cleanBankNameAndBranch(contract.lecturer.bankName, contract.lecturer.bankBranch),
        Cấp_bậc: contract.lecturer.academicCredential?.name || '',
        Hệ_số_lương: contract.lecturer.salaryCoefficient,
        Điện_thoại: contract.lecturer.phone || '',
        Email: contract.lecturer.email || '',
        Thời_gian_thực_hiện: `${formatDate(contract.startDate)} - ${formatDate(contract.endDate)}`,
        Số_tiết: contract.standardHours,
        Mức_tiền: formatMoney(contract.lecturerInvitationMoney?.money || 0),
        Tiền_text: formatMoney(contract.gross),
        Bằng_chữ_số_tiền: numberToVietnameseWords(contract.gross),
        Tiền_thuế_Text: formatMoney(contract.tax),
        Tiền_thực_nhận_Text: formatMoney(contract.net),
        Bằng_chữ_của_thực_nhận: numberToVietnameseWords(contract.net),
        Số_thanh_lý: contract.liquidationNumber || '                 ',
        Kỳ: contract?.semester?.name || '',
        Đợt: contract?.projectBatch?.name || '                 ',
        Ngành: contract.facultyDepartment?.name || '                                  ',
        Khóa: contract.facultyDepartment?.code || '                 ',
        Khoá: contract.facultyDepartment?.code || '                 ',
      };

      const zip = new PizZip(templateBuffer);
      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        delimiters: { start: '«', end: '»' },
      });

      doc.render(templateData);

      const objectKey = this.buildSavedContractObjectKey(contract);

      await this.minioService.upload(
        doc.getZip().generate({
          type: 'nodebuffer',
          compression: 'DEFLATE',
        }),
        objectKey,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        this.buildContractFileName(contract),
        this.bucketName,
      );
    }

    await this.contractRepository.update(
      {
        type: ContractType.PROJECT,
        projectBatchId,
        isSaved: false,
      },
      { isSaved: true },
    );

    return { saved: contracts.length };
  }

  private buildSavedContractObjectKey(contract: ContractEntity): string {
    return [
      'contracts',
      'project',
      sanitizeFilename(contract.academicYear?.yearCode || contract.academicYearId),
      sanitizeFilename(contract.projectBatch?.name || contract.projectBatchId || 'unknown-project-batch'),
      sanitizeFilename(
        contract.facultyDepartment?.code || contract.facultyDepartment?.name || contract.facultyDepartmentId,
      ),
      sanitizeFilename(
        [
          contract.educationalSystem?.educationLevels || '',
          contract.educationalSystem?.tuitions || '',
          contract.educationalSystem?.studentCategory || '',
        ]
          .filter(Boolean)
          .join('_') || contract.educationalSystemId,
      ),
      `${contract.id}_${this.buildContractFileName(contract)}`,
    ].join('/');
  }

  private buildContractFileName(contract: ContractEntity): string {
    return sanitizeFilename(
      `HopDong_DoAn_${contract.lecturer?.fullName || contract.visitingLecturerId}_${contract.lecturer?.citizenId || contract.id}.docx`,
    );
  }
}
