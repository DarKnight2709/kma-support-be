import { HttpService } from '@nestjs/axios';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import Docxtemplater from 'docxtemplater';
import * as ExcelJS from 'exceljs';
import * as https from 'https';
import { Client } from 'minio';
import PizZip from 'pizzip';
import { firstValueFrom } from 'rxjs';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ContractNumberEntity } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import {
  cleanBankNameAndBranch,
  formatContractNumber,
  formatDate,
  formatMoney,
  getGenderTitle,
  numberToVietnameseWords,
  sanitizeFilename,
} from 'src/shared/utils/utils';
import Stream from 'stream';
import { DataSource, Repository } from 'typeorm';
import { FileUploadResponseDto } from '../files/files.dto';
import {
  ExportContractsDto,
  PreviewContractDto,
} from '../visiting-lecturer/visiting-lecturer.dto';

@Injectable()
export class ContractFormService {
  private readonly logger = new Logger(ContractFormService.name);
  private readonly bucketName: string;
  private readonly bucketNameTemp: string;
  private readonly unsafeAgent = new https.Agent({
    rejectUnauthorized: false,
  });

  constructor(
    @InjectMinio()
    private readonly minioClient: Client,
    private readonly configService: ConfigService,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(ContractNumberEntity)
    private readonly contractNumberRepository: Repository<ContractNumberEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    private readonly httpService: HttpService,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    private readonly dataSource: DataSource,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp =
      this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
    this.initializeBucket();
  }

  async getAllContractForm() {
    try {
      const contractForms = await this.educationalSystemRepository.find({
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
      return contractForms;
    } catch (error) {
      this.logger.error('❌ Lỗi khi lấy danh sách hợp đồng mẫu', error);
      throw new Error('Không thể lấy danh sách hợp đồng mẫu');
    }
  }

  async uploadContractForm(
    educationSystemId: string,
    file: Express.Multer.File,
  ) {
    try {
      const educationalSystem = await this.educationalSystemRepository.findOne({
        where: { id: educationSystemId },
      });
      if (!educationalSystem) {
        throw new NotFoundException('Hệ đào tạo không tồn tại');
      }
      const fileUploadResponse = await this.uploadFile(file);
      educationalSystem.contractForm = fileUploadResponse;
      await this.educationalSystemRepository.save(educationalSystem);
      return educationalSystem;
    } catch (error) {
      this.logger.error('❌ Lỗi khi tải lên hợp đồng mẫu', error);
      throw new BadRequestException('Không thể tải lên hợp đồng mẫu');
    }
  }

  /**
   * Tải file từ một URL và ghi đè (replace) lên MinIO
   * @param objectName Tên/đường dẫn file trên MinIO (ví dụ: 'documents/my-file.docx')
   * @param fileUrl URL tạm thời của file do OnlyOffice cung cấp
   */
  async replaceFileFromUrl(objectName: string, fileUrl: string): Promise<void> {
    try {
      this.logger.log(`Bắt đầu tải file từ: ${fileUrl}`);

      // 1. Tải file từ URL của OnlyOffice dưới dạng stream
      const response = await firstValueFrom(
        this.httpService.get(fileUrl, {
          responseType: 'stream',
          httpsAgent: this.unsafeAgent,
        }),
      );

      // 2. Upload stream đó lên MinIO
      // putObject sẽ tự động GHI ĐÈ nếu objectName đã tồn tại.
      this.logger.log(
        `Bắt đầu upload (thay thế) file lên MinIO: ${this.bucketName}/${objectName}`,
      );

      const contentType =
        response.headers['content-type'] || 'application/octet-stream';
      const contentLength = response.headers['content-length']
        ? parseInt(response.headers['content-length'], 10)
        : undefined;

      // Đặt MetaData để trình duyệt không cache file
      const metaData = {
        'Content-Type': contentType,
        // Chỉ thị quan trọng nhất
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      };

      await this.minioClient.putObject(
        this.bucketName,
        objectName,
        response.data, // response.data ở đây là một stream
        contentLength,
        metaData,
      );

      this.logger.log(`Thay thế file thành công: ${objectName}`);
    } catch (error) {
      this.logger.error(
        `Lỗi khi thay thế file trên MinIO: ${objectName}`,
        error.stack,
      );
      throw new Error('Không thể thay thế file trên MinIO');
    }
  }

  async generateContractsZipRefactored(
    filters: ExportContractsDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (
      filters.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(filters.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    // Kiểm tra xem tất cả các quy chuẩn đã được duyệt chưa
    const standardsApprovedAll = await this.standardRepository
      .createQueryBuilder('s')
      .where('s.academicYearId = :academicYearId', {
        academicYearId: filters.academicYearId,
      })
      .andWhere('s.semester = :semester', {
        semester: filters.semester,
      })
      .andWhere('s.officeApproved = :officeApproved', {
        officeApproved: false,
      })
      .andWhere('s.isOfficialStandard = :isOfficialStandard', {
        isOfficialStandard: true,
      })
      .andWhere(
        '(s.firstVisitingLecturerId IS NOT NULL OR s.secondVisitingLecturerId IS NOT NULL)',
      )
      .getExists();

    if (standardsApprovedAll) {
      throw new BadRequestException(
        'Không có hợp đồng nào hoặc hợp đồng chưa được duyệt toàn bộ.',
      );
    }

    try {
      const { contractFiles, contractsData } = await this.generateContractFiles(
        filters,
        isAdmin,
        permission,
        false,
      );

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

      // Tạo và thêm 3 file excel vào archive
      try {
        // 1. File thống kê chuyển khoản trước thuế
        const beforeTaxExcelBuffer = await this.createTransferSummaryExcel(
          contractsData,
          filters,
          false,
        );
        archive.append(beforeTaxExcelBuffer, {
          name: 'Thongke_chuyenkhoan_truocthue.xlsx',
        });
        this.logger.log(
          '✅ Đã thêm file Excel thống kê chuyển khoản trước thuế',
        );

        // 2. File thống kê chuyển khoản sau thuế
        const afterTaxExcelBuffer = await this.createTransferSummaryExcel(
          contractsData,
          filters,
          true,
        );
        archive.append(afterTaxExcelBuffer, {
          name: 'Thongke_chuyenkhoan_sauthue.xlsx',
        });
        this.logger.log('✅ Đã thêm file Excel thống kê chuyển khoản sau thuế');

        // 3. File bảng kê tổng hợp thuế
        const taxSummaryExcelBuffer = await this.createTaxSummaryExcel(
          contractsData,
          filters,
        );
        archive.append(taxSummaryExcelBuffer, {
          name: 'BangKeTongHopThue.xlsx',
        });
        this.logger.log('✅ Đã thêm file Excel bảng kê tổng hợp thuế');
      } catch (excelError) {
        this.logger.error('Lỗi khi tạo file Excel:', excelError);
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
    try {
      const { contractFiles, contractsData } = await this.generateContractFiles(
        filters,
        isAdmin,
        permission,
        true,
      );

      if (
        !contractsData ||
        contractsData.length === 0 ||
        !Array.isArray(contractsData)
      ) {
        throw new BadRequestException('Không tìm thấy hợp đồng nào để xuất');
      }

      const entries = [...contractFiles.entries()];
      const [fileName, fileBuffer] = entries[0];

      const sanitizedFileName = sanitizeFilename(fileName + Date.now());

      const uploadResponse = await this.uploadToMinio(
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
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        originalName: fileName,
        size: fileBuffer.length,
        uploadedAt: new Date(),
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khi tạo xuất hợp đồng:', error);
      throw new BadRequestException(
        'Không thể tạo xuất hợp đồng! Lỗi hoặc bạn không có quyền thực hiện hành động này',
      );
    }
  }

  private async initializeBucket(): Promise<void> {
    try {
      const bucketExists = await this.minioClient.bucketExists(this.bucketName);
      const bucketTempExists = await this.minioClient.bucketExists(
        this.bucketNameTemp,
      );
      if (!bucketExists) {
        await this.minioClient.makeBucket(this.bucketName, 'us-east-1');
        this.logger.log(
          `✅ Bucket "${this.bucketName}" đã được tạo thành công`,
        );

        await this.setBucketPublic(this.bucketName);
        this.logger.log(`🌐 Bucket "${this.bucketName}" đã được set PUBLIC`);
      }
      if (!bucketTempExists) {
        await this.minioClient.makeBucket(this.bucketNameTemp, 'us-east-1');
        this.logger.log(
          `✅ Bucket "${this.bucketNameTemp}" đã được tạo thành công`,
        );

        await this.setBucketPublic(this.bucketNameTemp);
        this.logger.log(
          `🌐 Bucket "${this.bucketNameTemp}" đã được set PUBLIC`,
        );
      }
    } catch (error) {
      this.logger.error('❌ Lỗi khi khởi tạo bucket:', error);
      throw new Error('Không thể khởi tạo bucket MinIO');
    }
  }

  private async setBucketPublic(bucketName: string): Promise<void> {
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${bucketName}/*`],
        },
      ],
    };

    await this.minioClient.setBucketPolicy(bucketName, JSON.stringify(policy));
  }

  private async uploadFile(
    file: Express.Multer.File,
  ): Promise<FileUploadResponseDto> {
    const mimeType = file.mimetype;
    const buffer = file.buffer;
    const originalName = file.originalname;
    const fileName = this.generateFileName(originalName);
    const url = await this.uploadToMinio(
      buffer,
      fileName,
      mimeType,
      originalName,
    );
    return {
      originalName,
      fileName,
      url,
      size: buffer.length,
      mimeType,
      fileType: 'document',
      uploadedAt: new Date(),
    };
  }

  private generateFileName(originalName: string): string {
    const sanitizedName = sanitizeFilename(originalName);
    const timestamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[-:]/g, '')
      .replace('T', '-');
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const extension = originalName.split('.').pop();
    const filename = `${sanitizedName}-${timestamp}-${randomSuffix}.${extension}`;
    return filename;
  }

  private async uploadToMinio(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
    originalName: string,
    bucketName: string = this.bucketName,
  ): Promise<string> {
    try {
      await this.minioClient.putObject(
        bucketName,
        fileName,
        buffer,
        buffer.length,
        {
          'Content-Type': mimeType,
          'original-name': originalName,
        },
      );

      return fileName;
    } catch (error) {
      this.logger.error('❌ Lỗi khi upload file lên MinIO:', error);
      throw new Error('Không thể upload file lên MinIO');
    }
  }

  /**
   * Hàm helper để chuyển đổi Stream thành Buffer
   */
  private streamToBuffer(stream: Stream): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  /**
   * Tải contract form từ MinIO
   */
  private async getContractFormFromMinio(
    fileName: string,
  ): Promise<Buffer | null> {
    try {
      const stream = await this.minioClient.getObject(
        this.bucketName,
        fileName,
      );
      const buffer = await this.streamToBuffer(stream);
      return buffer;
    } catch (error) {
      this.logger.error(
        `Lỗi khi tải contract form từ MinIO: ${fileName}`,
        error,
      );
      return null;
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
      isVisitingLecturerApproved: isPreview === true ? undefined : true,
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

    const contractsData = await builder.getRawMany();

    if (
      !contractsData ||
      contractsData.length === 0 ||
      !Array.isArray(contractsData)
    ) {
      throw new BadRequestException(
        'Không tìm thấy hợp đồng nào để xuất! Lỗi hoặc bạn không có quyền thực hiện hành động này.',
      );
    }

    const contractForms = new Map<string, Buffer>();
    const contractFiles = new Map<string, Buffer>();

    for (const contractData of contractsData) {
      for (const eduSystem of contractData.educationalSystems || []) {
        try {
          // --- Lấy contract form từ cache hoặc MinIO ---
          let templateBuffer = contractForms.get(
            eduSystem.contractForm.fileName,
          );

          if (!templateBuffer) {
            templateBuffer =
              (await this.getContractFormFromMinio(
                eduSystem.contractForm.fileName,
              )) || undefined;
            if (!templateBuffer) {
              this.logger.warn(
                `Không thể tải contract form từ MinIO: ${eduSystem.contractForm.fileName}`,
              );
              continue;
            }
            contractForms.set(eduSystem.contractForm.fileName, templateBuffer);
          }

          // Date string
          const startDateString = formatDate(contractData.startDate, 'text');
          const endDateString = formatDate(contractData.endDate, 'text');
          const startDateNumeric = formatDate(contractData.startDate);
          const endDateNumeric = formatDate(contractData.endDate);

          // --- Tính toán ---
          const totalMoney = eduSystem.totalMoney || 0;
          const taxAmount = totalMoney > 2000000 ? totalMoney * 0.1 : 0;
          const netAmount =
            totalMoney > 2000000 ? totalMoney - taxAmount : totalMoney;

          const templateData = {
            Tại_đâu_xuất_hợp_đồng: filters.where || 'Học viện Kỹ thuật Mật mã',
            Ngày_bắt_đầu: startDateNumeric,
            Ngày_bắt_đầu_text: startDateString,
            Ngày_kết_thúc: endDateNumeric,
            Ngày_kết_thúc_text: endDateString,
            Số_hợp_đồng: formatContractNumber(
              eduSystem.firstCharacter,
              eduSystem.contractNumber,
              eduSystem.lastCharacter,
            ),
            Kỳ: filters.semester || '',
            Danh_xưng: getGenderTitle(contractData.gender),
            Họ_và_tên: contractData.fullName || '',
            Chức_vụ: contractData.position || '',
            Địa_chỉ_theo_CCCD: contractData.citizenIdAddress || '',
            CCCD: contractData.citizenId || '',
            Ngày_cấp: formatDate(contractData.citizenIdIssueDate),
            Nơi_cấp: contractData.citizenIdIssuePlace || '',
            Nơi_công_tác: contractData.workPlace || '',
            Mã_số_thuế: contractData.taxCode || '',
            Số_tài_khoản: contractData.bankAccount || '',
            Tại_ngân_hàng: cleanBankNameAndBranch(
              contractData.bankName,
              contractData.bankBranch,
            ),
            Cấp_bậc: contractData.academicCredential?.name || '',
            Hệ_số_lương: contractData.salaryCoefficient
              ? Number(contractData.salaryCoefficient).toFixed(2)
              : '0.00',
            Điện_thoại: contractData.phone || '',
            Email: contractData.email || '',
            Thời_gian_thực_hiện: `${startDateNumeric} - ${endDateNumeric}`,
            Số_tiết: eduSystem.totalStandardHours
              ? Number(eduSystem.totalStandardHours).toFixed(2)
              : '0.00',
            Mức_tiền: formatMoney(eduSystem.money || 0),
            Tiền_text: formatMoney(totalMoney),
            Bằng_chữ_số_tiền: numberToVietnameseWords(totalMoney),
            Tiền_thuế_Text: formatMoney(taxAmount),
            Tiền_thực_nhận_Text: formatMoney(netAmount),
            Bằng_chữ_của_thực_nhận: numberToVietnameseWords(netAmount),
            Số_thanh_lý: formatContractNumber(
              eduSystem.firstCharacter,
              eduSystem.liquidationNumber,
              eduSystem.lastCharacter,
            ),
          };

          // --- Tạo file docx ---
          const zip = new PizZip(templateBuffer);
          const doc = new Docxtemplater(zip, {
            paragraphLoop: true,
            linebreaks: true,
            delimiters: { start: '«', end: '»' },
          });

          doc.render(templateData);

          const buffer = doc.getZip().generate({
            type: 'nodebuffer',
            compression: 'DEFLATE',
          });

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

  /**
   * Tạo file Excel thống kê chuyển khoản (trước thuế hoặc sau thuế)
   */
  private async createTransferSummaryExcel(
    contractsData: any[],
    filters: ExportContractsDto,
    isAfterTax: boolean,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(
      'Thống kê chuyển khoản' + (isAfterTax ? ' sau thuế' : ' trước thuế'),
    );

    // Set column widths
    worksheet.columns = [
      { width: 5 }, // STT
      { width: 15 }, // Số HĐ
      { width: 25 }, // Đơn vị thụ hưởng
      { width: 15 }, // Số điện thoại
      { width: 15 }, // Mã số thuế
      { width: 20 }, // Số tài khoản
      { width: 50 }, // Tại ngân hàng
      { width: 15 }, // Số tiền
    ];

    // Header rows
    worksheet.mergeCells('A1:H1');
    worksheet.getCell('A1').value = 'BAN CƠ YẾU CHÍNH PHỦ';
    worksheet.getCell('A1').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A1').font = { bold: true };

    worksheet.mergeCells('A2:H2');
    worksheet.getCell('A2').value = 'HỌC VIỆN KỸ THUẬT MẬT MÃ';
    worksheet.getCell('A2').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A2').font = { bold: true };

    worksheet.mergeCells('A4:H4');
    worksheet.getCell('A4').value = 'BẢNG KÊ CHI TIẾT THÔNG TIN CHUYỂN KHOẢN';
    worksheet.getCell('A4').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A4').font = { bold: true, size: 14 };

    // Get academic year info
    let academicYearName = '';
    if (filters.academicYearId) {
      const academicYear = await this.academicYearRepository.findOne({
        where: { id: filters.academicYearId },
      });
      if (academicYear) {
        academicYearName = academicYear.yearCode;
      }
    }

    worksheet.mergeCells('A6:H6');
    const contentText = `Nội dung: ${filters.semester || ''} năm học ${academicYearName}`;
    worksheet.getCell('A6').value = contentText;
    worksheet.getCell('A6').font = { bold: true };

    // Table headers
    const headerRow = worksheet.getRow(7);
    headerRow.values = [
      'STT',
      'Số HĐ',
      'Đơn vị thụ hưởng',
      'Số điện thoại',
      'Mã số thuế',
      'Số tài khoản',
      'Tại ngân hàng',
      'Số tiền (VNĐ)',
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    headerRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Data rows
    let rowIndex = 8;
    let totalAmount = 0;
    let stt = 1;

    for (const contractData of contractsData) {
      for (const eduSystem of contractData.educationalSystems || []) {
        const totalMoney = eduSystem.totalMoney || 0;
        const taxAmount = totalMoney > 2000000 ? totalMoney * 0.1 : 0;
        const netAmount =
          totalMoney > 2000000 ? totalMoney - taxAmount : totalMoney;
        const amount = isAfterTax ? netAmount : totalMoney;

        // Format số hợp đồng với ký tự đầu/cuối
        const contractNumberFormatted = formatContractNumber(
          eduSystem.contractNumber,
          eduSystem.firstCharacter,
          eduSystem.lastCharacter,
        );
        const contractNumberDisplay = eduSystem.contractNumber
          ? `${contractNumberFormatted}/HĐ-ĐT`
          : '/HĐ-ĐT';

        const row = worksheet.getRow(rowIndex);
        row.values = [
          stt,
          contractNumberDisplay,
          contractData.fullName,
          contractData.phone || '',
          contractData.taxCode || '',
          contractData.bankAccount || '',
          cleanBankNameAndBranch(
            contractData.bankName,
            contractData.bankBranch,
          ),
          amount,
        ];

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });

        // Format currency
        row.getCell(8).numFmt = '#,##0';

        totalAmount += amount;
        rowIndex++;
        stt++;
      }
    }

    // Total row
    const totalRow = worksheet.getRow(rowIndex);
    totalRow.values = ['', '', '', '', '', '', 'Tổng cộng:', totalAmount];
    totalRow.font = { bold: true };
    totalRow.getCell(8).numFmt = '#,##0';
    totalRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Note row
    rowIndex++;
    worksheet.mergeCells(`A${rowIndex}:H${rowIndex}`);
    const noteText = isAfterTax
      ? 'Ghi chú: Số tiền chuyển khoản là số tiền sau thuế'
      : 'Ghi chú: Số tiền chuyển khoản là số tiền trước thuế';
    worksheet.getCell(`A${rowIndex}`).value = noteText;
    worksheet.getCell(`A${rowIndex}`).font = { italic: true };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /**
   * Tạo file Excel bảng kê tổng hợp thuế
   */
  private async createTaxSummaryExcel(
    contractsData: any[],
    filters: ExportContractsDto,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Bảng kê tổng hợp thuế');

    // Set column widths
    worksheet.columns = [
      { width: 5 }, // STT
      { width: 15 }, // Số HĐ
      { width: 20 }, // Người thực hiện
      { width: 30 }, // Nội dung chi tiêu
      { width: 15 }, // Số CCCD
      { width: 12 }, // Ngày cấp
      { width: 35 }, // Nơi cấp
      { width: 40 }, // Địa chỉ CCCD
      { width: 15 }, // Số điện thoại
      { width: 15 }, // Mã số thuế
      { width: 15 }, // Số tiền
      { width: 15 }, // Trừ thuế
      { width: 15 }, // Còn lại
    ];

    // Header rows
    worksheet.mergeCells('A1:M1');
    worksheet.getCell('A1').value = 'BAN CƠ YẾU CHÍNH PHỦ';
    worksheet.getCell('A1').font = { bold: true };
    worksheet.getCell('A1').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };

    worksheet.mergeCells('A2:M2');
    worksheet.getCell('A2').value = 'HỌC VIỆN KỸ THUẬT MẬT MÃ';
    worksheet.getCell('A2').font = { bold: true };
    worksheet.getCell('A2').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };

    worksheet.mergeCells('A4:M4');
    worksheet.getCell('A4').value = 'BẢNG KÊ TỔNG HỢP THUẾ';
    worksheet.getCell('A4').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A4').font = { bold: true, size: 14 };

    // worksheet.mergeCells('A5:M5');
    // worksheet.getCell('A5').value = 'Hợp đồng hướng dẫn đồ án tốt nghiệp';
    // worksheet.getCell('A5').alignment = {
    //   horizontal: 'center',
    //   vertical: 'middle',
    // };
    // worksheet.getCell('A5').font = { italic: true };

    // Table headers
    const headerRow = worksheet.getRow(7);
    headerRow.values = [
      'STT',
      'Số HĐ',
      'Người thực hiện',
      'Nội dung chi tiêu',
      'Số CCCD',
      'Ngày cấp',
      'Nơi cấp',
      'Địa chỉ CCCD',
      'Số điện thoại',
      'Mã số thuế',
      'Số tiền',
      'Trừ thuế',
      'Còn lại',
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    headerRow.height = 30;
    headerRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Data rows
    let rowIndex = 8;
    let totalAmount = 0;
    let totalTax = 0;
    let totalNet = 0;
    let stt = 1;

    for (const contractData of contractsData) {
      for (const eduSystem of contractData.educationalSystems || []) {
        const totalMoney = eduSystem.totalMoney || 0;
        const taxAmount = totalMoney > 2000000 ? totalMoney * 0.1 : 0;
        const netAmount =
          totalMoney > 2000000 ? totalMoney - taxAmount : totalMoney;

        // Format số hợp đồng với ký tự đầu/cuối
        const contractNumberFormatted = formatContractNumber(
          eduSystem.contractNumber,
          eduSystem.firstCharacter,
          eduSystem.lastCharacter,
        );
        const contractNumberDisplay = eduSystem.contractNumber
          ? `${contractNumberFormatted}/HĐ-ĐT`
          : '/HĐ-ĐT';

        const row = worksheet.getRow(rowIndex);
        row.values = [
          stt,
          contractNumberDisplay,
          contractData.fullName,
          'Hợp đồng giao khoán công việc',
          contractData.citizenId || '',
          formatDate(contractData.citizenIdIssueDate),
          contractData.citizenIdIssuePlace || '',
          contractData.citizenIdAddress || '',
          contractData.phone || '',
          contractData.taxCode || '',
          totalMoney,
          taxAmount,
          netAmount,
        ];

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });

        // Format currency
        row.getCell(11).numFmt = '#,##0';
        row.getCell(12).numFmt = '#,##0';
        row.getCell(13).numFmt = '#,##0';

        totalAmount += totalMoney;
        totalTax += taxAmount;
        totalNet += netAmount;
        rowIndex++;
        stt++;
      }
    }

    // Total row
    const totalRow = worksheet.getRow(rowIndex);
    totalRow.values = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'Tổng cộng:',
      { formula: `SUM(K8:K${rowIndex - 1})` },
      { formula: `SUM(L8:L${rowIndex - 1})` },
      { formula: `SUM(M8:M${rowIndex - 1})` },
    ];
    totalRow.font = { bold: true };
    totalRow.getCell(11).numFmt = '#,##0';
    totalRow.getCell(12).numFmt = '#,##0';
    totalRow.getCell(13).numFmt = '#,##0';
    totalRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Total in words row
    rowIndex++;
    worksheet.mergeCells(`A${rowIndex}:M${rowIndex}`);
    const totalInWords = numberToVietnameseWords(totalAmount);
    worksheet.getCell(`A${rowIndex}`).value =
      `Bằng chữ: ${totalInWords.charAt(0).toUpperCase() + totalInWords.slice(1)} chẵn.`;
    worksheet.getCell(`A${rowIndex}`).font = { italic: true };

    // Empty row
    rowIndex += 2;

    // Date and signature rows
    worksheet.mergeCells(`I${rowIndex}:M${rowIndex}`);
    worksheet.getCell(`I${rowIndex}`).value = 'Ngày ... tháng ... năm 2025';
    worksheet.getCell(`I${rowIndex}`).alignment = { horizontal: 'center' };
    worksheet.getCell(`I${rowIndex}`).font = { italic: true };

    rowIndex += 2;
    worksheet.mergeCells(`D${rowIndex}:F${rowIndex}`);
    worksheet.getCell(`D${rowIndex}`).value = 'Người lập bảng';
    worksheet.getCell(`D${rowIndex}`).alignment = { horizontal: 'center' };
    worksheet.getCell(`D${rowIndex}`).font = { bold: true };

    worksheet.mergeCells(`I${rowIndex}:M${rowIndex}`);
    worksheet.getCell(`I${rowIndex}`).value = 'Trưởng phòng Đào tạo';
    worksheet.getCell(`I${rowIndex}`).alignment = { horizontal: 'center' };
    worksheet.getCell(`I${rowIndex}`).font = { bold: true };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private mapContractData(
    lecturer: VisitingLecturerEntity,
    calculatedFields: {
      totalStandardHours: number;
    },
    lectureInvitationMoneys: LectureInvitationMoneyEntity[],
    contractNumbersMap: Map<string, ContractNumberEntity>,
  ) {
    const allStandards = [
      ...(lecturer.firstVisitingStandards || []),
      ...(lecturer.secondVisitingStandards || []),
    ];

    const startDate = Math.min(
      ...allStandards.map((std) =>
        std.startDate ? new Date(std.startDate).getTime() : 0,
      ),
    );
    const endDate = Math.max(
      ...allStandards.map((std) =>
        std.endDate ? new Date(std.endDate).getTime() : 0,
      ),
    );

    // Nhóm theo educationalSystem.id
    const groupedMap = new Map<string, any>();

    // Tính giờ cho first visiting lecturer (70% làm tròn 2 chữ số nếu có second lecturer, 100% nếu không)
    for (const standard of lecturer.firstVisitingStandards || []) {
      if (!standard.educationalSystem) continue;

      const eduSysId = standard.educationalSystem.id;
      const contractForm = standard.educationalSystem.contractForm;
      const hours = Number(standard.standardHours || 0);
      const adjustedHours =
        standard.secondVisitingLecturerId || standard.secondLecturerId
          ? Math.round(hours * 0.7 * 100) / 100 // Làm tròn đến 2 chữ số thập phân
          : hours;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: standard.educationalSystem.educationLevels,
          tuitions: standard.educationalSystem.tuitions,
          totalStandardHours: adjustedHours,
          contractForm: contractForm,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += adjustedHours;
      }
    }

    // Tính giờ cho second visiting lecturer (tổng trừ đi phần 70% đã làm tròn của first lecturer)
    for (const standard of lecturer.secondVisitingStandards || []) {
      if (!standard.educationalSystem) continue;

      const eduSysId = standard.educationalSystem.id;
      const contractForm = standard.educationalSystem.contractForm;
      const hours = Number(standard.standardHours || 0);
      // Second lecturer = Tổng - (First lecturer đã làm tròn)
      const firstLecturerHours = Math.round(hours * 0.7 * 100) / 100;
      const adjustedHours =
        Math.round((hours - firstLecturerHours) * 100) / 100;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: standard.educationalSystem.educationLevels,
          tuitions: standard.educationalSystem.tuitions,
          totalStandardHours: adjustedHours,
          contractForm: contractForm,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += adjustedHours;
      }
    }

    // Thêm thông tin money và contract number vào mỗi educational system
    const educationalSystemsWithMoney = Array.from(groupedMap.values()).map(
      (eduSys) => {
        // Tìm money phù hợp với educationalSystemId và academicCredentialId
        const matchedMoney = lectureInvitationMoneys.find(
          (money) =>
            money.educationalSystemId === eduSys.educationalSystemId &&
            money.academicCredentialId === lecturer.academicCredential?.id,
        );

        // Tìm contract number phù hợp với lecturerId và educationalSystemId
        const contractNumberKey = `${lecturer.id}|${eduSys.educationalSystemId}`;
        const contractNumberEntity = contractNumbersMap.get(contractNumberKey);

        return {
          ...eduSys,
          money: matchedMoney ? Number(matchedMoney.money) : null,
          totalMoney: matchedMoney
            ? Number(matchedMoney.money) * eduSys.totalStandardHours
            : null,
          contractNumber: contractNumberEntity?.contractNumber || null,
          liquidationNumber: contractNumberEntity?.liquidationNumber || null,
          firstCharacter: contractNumberEntity?.firstCharacter || '',
          lastCharacter: contractNumberEntity?.lastCharacter || '',
        };
      },
    );

    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      email: lecturer.email,
      phone: lecturer.phone,
      position: lecturer.position,
      citizenId: lecturer.citizenId,
      citizenIdAddress: lecturer.citizenIdAddress,
      citizenIdIssueDate: lecturer.citizenIdIssueDate,
      citizenIdIssuePlace: lecturer.citizenIdIssuePlace,
      workPlace: lecturer.workPlace,
      salaryCoefficient: lecturer.salaryCoefficient,
      gender: lecturer.gender,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      bankAccount: lecturer.bankAccount,
      bankName: lecturer.bankName,
      bankBranch: lecturer.bankBranch,
      taxCode: lecturer.taxCode,
      academyApproved: lecturer.academyApproved,
      educationalSystems: educationalSystemsWithMoney,
      academicCredential: lecturer?.academicCredential
        ? {
            id: lecturer.academicCredential.id,
            name: lecturer.academicCredential.name,
          }
        : null,
      facultyDepartment: lecturer?.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : null,
      totalStandardHours: calculatedFields.totalStandardHours,
    };
  }
}
