import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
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
import { DataSource, Repository } from 'typeorm';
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
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
  }

  async generateContractsZip(filters: ExportContractsDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (filters.facultyDepartmentId && !isAdmin && !permission.scope.includes(filters.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
  }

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
    const { semesterIds, semesters } = await extractSemesterIds(filters.semesterId, this.dataSource);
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

    const data = contractsData.map((c) => ({ ...c, semester: semesters[0] }));

    for (const contractData of data) {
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

        const buffer = await this.docxtemplateService.assignData(templateBuffer, contractData, filters, eduSystem);

        const fileName = `HopDong_${contractData.fullName}_${contractData.citizenId}.docx`;
        contractFiles.set(fileName, buffer);
      } catch (err) {
        this.logger.error(`Lỗi khi xử lý hợp đồng cho ${contractData.fullName} - hệ ${eduSystem.educationLevels}`, err);
      }
    }

    return {
      contractForms,
      contractFiles,
      contractsData: data,
      semester: semesters[0],
    };
  }

  async saveContractsToMinio(semesterId: string) {
    const contracts = await this.contractRepository.find({
      where: {
        type: ContractType.INVITATION,
        semesterId,
        isSaved: false,
      },
      relations: {
        academicYear: true,
        semester: true,
        educationalSystem: true,
        facultyDepartment: true,
        approvalWorkflowInstance: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (contracts.length === 0) {
      throw new BadRequestException('Không tìm thấy hợp đồng nào để lưu');
    }

    const invalidContracts = contracts.filter((contract) => !contract.approvalWorkflowInstance?.fullyApproved);
    if (invalidContracts.length > 0) {
      throw new BadRequestException('Các hợp đồng chưa được tài chính duyệt toàn bộ. Không thể lưu hợp đồng!');
    }

    const filters = Object.assign(new ExportContractsDto(), { semesterId });
    const templateCache = new Map<string, Buffer>();

    for (const contract of contracts) {
      const templateFileName = contract.educationalSystem?.contractForm?.fileName;
      if (!templateFileName) {
        throw new BadRequestException(`Hệ đào tạo của hợp đồng ${contract.id} chưa có mẫu hợp đồng`);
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
        type: ContractType.INVITATION,
        semesterId,
        isSaved: false,
      },
      { isSaved: true },
    );

    return { saved: contracts.length };
  }

  private buildSavedContractObjectKey(contract: ContractEntity): string {
    return [
      'contracts',
      'invitation',
      sanitizeFilename(contract.academicYear?.yearCode || contract.academicYearId),
      sanitizeFilename(contract.semester?.name || contract.semesterId || 'unknown-semester'),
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
      `HopDong_${contract.lecturer?.fullName || contract.visitingLecturerId}_${contract.lecturer?.citizenId || contract.id}.docx`,
    );
  }
}
