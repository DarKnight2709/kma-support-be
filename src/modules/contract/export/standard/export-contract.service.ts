/* eslint-disable @typescript-eslint/no-require-imports */
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { ExportContractsDto } from 'src/modules/contract/contract.dto';
import { DocxtemplateService } from 'src/modules/contract/docxtemplate.service';
import { ExcelService } from 'src/modules/contract/export/base-service/excel.service';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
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
import archiver = require('archiver');

export interface ContractZipExportResult {
  archive: archiver.Archiver;
  filename: string;
  metadata: {
    totalFiles: number;
    totalContracts: number;
    size: number;
  };
}

export interface ContractPreviewResult {
  originalName: string;
  fileName: string;
  url: string;
  size: number;
  mimeType: string;
  fileType: string;
  uploadedAt: Date;
}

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

  async saveContractsToMinio(semesterId: string, where?: string) {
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

      const contractBuffer = this.renderContract(templateBuffer, contract, where);

      const objectKey = this.buildSavedContractObjectKey(contract);

      await this.minioService.upload(
        contractBuffer,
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

  async previewContract(
    contractId: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<ContractPreviewResult> {
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, type: ContractType.INVITATION },
      relations: {
        academicYear: true,
        semester: true,
        educationalSystem: true,
        facultyDepartment: true,
      },
    });

    if (!contract) {
      throw new NotFoundException('Không tìm thấy hợp đồng mời giảng');
    }
    if (!isAdmin && !permission.scope.includes(contract.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xem trước hợp đồng giảng viên mời ở khoa này');
    }

    const templateFileName = contract.educationalSystem?.contractForm?.fileName;
    if (!templateFileName) {
      throw new BadRequestException('Hệ đào tạo chưa có mẫu hợp đồng');
    }

    const templateBuffer = await this.minioService.getFile(templateFileName, this.bucketName);
    if (!templateBuffer) {
      throw new NotFoundException(`Không tìm thấy mẫu hợp đồng: ${templateFileName}`);
    }

    const buffer = this.renderContract(templateBuffer, contract);
    const originalName = this.buildDownloadContractFileName(contract);
    const fileName = `previews/invitation/${contract.id}-${Date.now()}.docx`;
    const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const url = await this.minioService.upload(buffer, fileName, mimeType, originalName, this.bucketNameTemp);

    return {
      originalName,
      fileName,
      url,
      size: buffer.length,
      mimeType,
      fileType: 'docx',
      uploadedAt: new Date(),
    };
  }

  async exportContracts(
    queryDto: ExportContractsDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<ContractZipExportResult> {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất hợp đồng giảng viên mời ở khoa này');
    }

    const where: FindOptionsWhere<ContractEntity> = {
      type: ContractType.INVITATION,
      semesterId: queryDto.semesterId,
      educationalSystemId: queryDto.educationalSystemId,
      visitingLecturerId: queryDto.visitingLecturerId,
      facultyDepartmentId: queryDto.facultyDepartmentId
        ? queryDto.facultyDepartmentId
        : !isAdmin
          ? In(permission.scope)
          : undefined,
      isSaved: true,
    };

    const contracts = await this.contractRepository.find({
      where,
      relations: {
        academicYear: true,
        semester: true,
        educationalSystem: true,
        facultyDepartment: true,
      },
      order: { createdAt: 'ASC' },
    });

    if (contracts.length === 0) {
      throw new BadRequestException('Không tìm thấy hợp đồng mời giảng đã lưu nào phù hợp với tiêu chí lọc');
    }

    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.on('error', (err: Error) => {
      throw new BadRequestException(`Không thể tạo zip: ${err.message}`);
    });

    const usedEntryNames = new Set<string>();
    for (const contract of contracts) {
      const objectKey = this.buildSavedContractObjectKey(contract);
      const fileBuffer = await this.minioService.getFile(objectKey, this.bucketName);
      if (!fileBuffer) {
        throw new NotFoundException(`Không tìm thấy file hợp đồng trên MinIO: ${objectKey}`);
      }

      archive.append(fileBuffer, { name: this.buildZipEntryName(contract, usedEntryNames) });
    }

    return {
      archive,
      filename: this.buildZipName(
        'hop_dong_moi_giang',
        contracts,
        !!queryDto.visitingLecturerId,
        !!queryDto.facultyDepartmentId,
      ),
      metadata: {
        totalFiles: contracts.length,
        totalContracts: contracts.length,
        size: archive.pointer(),
      },
    };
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
      `${this.buildContractFileName(contract)}_${contract.id}`,
    ].join('/');
  }

  private renderContract(templateBuffer: Buffer, contract: ContractEntity, where?: string): Buffer {
    const templateData = {
      Tại_đâu_xuất_hợp_đồng: where || 'Học viện Kỹ thuật Mật mã',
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
      Kỳ: contract.semester?.name || '',
    };

    const zip = new PizZip(templateBuffer);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '«', end: '»' },
    });

    doc.render(templateData);

    return doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });
  }

  private buildContractFileName(contract: ContractEntity): string {
    return sanitizeFilename(
      `HopDong_${contract.lecturer?.fullName || contract.visitingLecturerId}_${contract.lecturer?.code || contract.id}.docx`,
    );
  }

  private buildZipEntryName(contract: ContractEntity, usedEntryNames: Set<string>): string {
    const fileName = this.buildDownloadContractFileName(contract);
    if (!usedEntryNames.has(fileName)) {
      usedEntryNames.add(fileName);
      return fileName;
    }

    const uniqueName = fileName.replace(/\.docx$/i, `_${contract.contractNumber || contract.id}.docx`);
    usedEntryNames.add(uniqueName);
    return uniqueName;
  }

  private buildDownloadContractFileName(contract: ContractEntity): string {
    const fileNameWithoutExtension = sanitizeFilename(
      `HopDong_${contract.lecturer?.fullName || contract.visitingLecturerId}_${contract.lecturer?.code || contract.id}`,
    );

    return `${fileNameWithoutExtension}.docx`;
  }

  private buildZipName(
    prefix: string,
    contracts: ContractEntity[],
    hasLecturerFilter: boolean,
    hasFacultyDepartmentFilter: boolean,
  ): string {
    const firstContract = contracts[0];
    const parts = [
      prefix,
      firstContract.semester?.name,
      contracts.length === 1 || hasLecturerFilter ? firstContract.lecturer?.fullName : undefined,
      contracts.length === 1 || hasFacultyDepartmentFilter ? firstContract.facultyDepartment?.code : undefined,
      [
        firstContract.educationalSystem?.educationLevels,
        firstContract.educationalSystem?.tuitions,
        firstContract.educationalSystem?.studentCategory,
      ]
        .filter(Boolean)
        .join('_'),
    ].filter(Boolean);

    return `${sanitizeFilename(parts.join('_'))}.zip`;
  }
}
