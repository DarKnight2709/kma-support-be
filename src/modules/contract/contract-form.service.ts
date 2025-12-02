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
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import Stream from 'stream';
import { Repository } from 'typeorm';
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
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp =
      this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
    this.initializeBucket();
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

  async getAllContractForm() {
    try {
      const contractForms = await this.educationalSystemRepository.find({
        select: {
          id: true,
          educationLevels: true,
          tuitions: true,
          contractForm: true,
        },
        order: {
          educationLevels: 'ASC',
          tuitions: 'ASC',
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
    const sanitizedName = this.sanitizeFilename(originalName);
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

  sanitizeFilename(name: string): string {
    try {
      return name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    } catch (error) {
      console.error('Error sanitizing filename:', error);
      return '';
    }
  }

  private readonly unsafeAgent = new https.Agent({
    rejectUnauthorized: false,
  });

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
   * Chuyển đổi số thành chữ (tiếng Việt)
   */
  private numberToVietnameseWords(num: number): string {
    if (num === 0) return 'không đồng';

    const units = [
      '',
      'một',
      'hai',
      'ba',
      'bốn',
      'năm',
      'sáu',
      'bảy',
      'tám',
      'chín',
    ];
    const levels = ['', 'nghìn', 'triệu', 'tỷ'];

    const readGroup = (n: number): string => {
      const hundred = Math.floor(n / 100);
      const ten = Math.floor((n % 100) / 10);
      const unit = n % 10;

      let result = '';

      if (hundred > 0) {
        result += units[hundred] + ' trăm';
        if (ten === 0 && unit !== 0) result += ' lẻ';
      }

      if (ten > 1) {
        result += (result ? ' ' : '') + units[ten] + ' mươi';
        if (unit === 1) result += ' mốt';
        else if (unit > 0) result += ' ' + units[unit];
      } else if (ten === 1) {
        result += (result ? ' ' : '') + 'mười';
        if (unit > 0) result += ' ' + units[unit];
      } else if (unit > 0 && hundred > 0) {
        result += ' ' + units[unit];
      } else if (unit > 0) {
        result += (result ? ' ' : '') + units[unit];
      }

      return result.trim();
    };

    const groups: number[] = [];
    let tempNum = Math.floor(num);
    while (tempNum > 0) {
      groups.push(tempNum % 1000);
      tempNum = Math.floor(tempNum / 1000);
    }

    let result = '';
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i] > 0) {
        result += (result ? ' ' : '') + readGroup(groups[i]) + ' ' + levels[i];
      }
    }

    return result.trim() + ' đồng';
  }

  /**
   * Format ngày tháng theo định dạng dd/mm/yyyy
   */
  private formatDate(date: Date | string | null | undefined): string {
    if (!date) return '';
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  /**
   * Format số tiền theo định dạng VND
   */
  private formatMoney(amount: number): string {
    return new Intl.NumberFormat('vi-VN').format(amount);
  }

  /**
   * Format số hợp đồng hoặc số thanh lý với ký tự đầu và cuối
   * @param number - Số cần format
   * @param firstChar - Ký tự đầu (tùy chọn)
   * @param lastChar - Ký tự cuối (tùy chọn)
   * @returns String đã format (ví dụ: A001B)
   */
  private formatContractNumber(
    number: number | null | undefined,
    firstChar?: string,
    lastChar?: string,
  ): string {
    if (number === null || number === undefined) {
      return '   ';
    }
    const numStr = String(number).padStart(3, '0');
    const prefix = firstChar || '';
    const suffix = lastChar || '';
    return `${prefix}${numStr}${suffix}`;
  }

  /**
   * Lấy danh xưng dựa trên giới tính
   */
  private getTitle(gender: string): string {
    switch (gender?.toLowerCase()) {
      case 'male':
        return 'Ông';
      case 'female':
        return 'Bà';
      default:
        return 'Ông/Bà';
    }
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

  /**
   * Tạo file ZIP chứa các hợp đồng
   */
  async generateContractsZip(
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
        'Bạn không có quyền xuất hợp đồng giảng viên mời ở khoa này',
      );
    }
    try {
      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }
      if (!isAdmin) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id IN (:...facultyDepartmentIds)',
          {
            facultyDepartmentIds: filters.facultyDepartmentId
              ? [filters.facultyDepartmentId]
              : permission.scope,
          },
        );
      } else {
        if (filters.facultyDepartmentId) {
          baseQuery.andWhere(
            'lecturer.faculty_department_id = :facultyDepartmentId',
            {
              facultyDepartmentId: filters.facultyDepartmentId,
            },
          );
        }
      }

      // Build WHERE conditions cho visiting standards (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.semester) {
        filterConditions.push('semester = :semester');
        whereParams.semester = filters.semester;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 visiting standard match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_standards vs1 
          WHERE vs1.first_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_standards vs2 
          WHERE vs2.second_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), làm tròn 2 chữ số, 100% nếu không
      // Second lecturer: tổng trừ đi phần 70% đã làm tròn của first lecturer
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) 
              THEN ROUND(CAST(vs1.standard_hours AS DECIMAL) * 0.7, 2)
              ELSE CAST(vs1.standard_hours AS DECIMAL)
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL) - ROUND(CAST(vs2.standard_hours AS DECIMAL) * 0.7, 2)
          )
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Add calculated fields
      baseQuery.addSelect(totalStandardHoursSubquery, 'total_standard_hours');

      // Get paginated IDs
      const paginatedResults = await baseQuery.getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên nào để xuất');
      }

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết visiting standards với LEFT JOIN và WHERE
      // Với TypeORM QueryBuilder, sử dụng camelCase cho entity properties
      const firstStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstStandards.academicYearId')
                  .replace('semester', 'firstStandards.semester')
                  .replace(
                    'educational_system_id',
                    'firstStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const secondStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondStandards.academicYearId')
                  .replace('semester', 'secondStandards.semester')
                  .replace(
                    'educational_system_id',
                    'secondStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const lecturersWithStandards = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingStandards',
          'firstStandards',
          firstStandardsCondition,
        )
        .leftJoinAndSelect('firstStandards.course', 'firstCourse')
        .leftJoinAndSelect('firstStandards.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'firstStandards.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect(
          'lecturer.secondVisitingStandards',
          'secondStandards',
          secondStandardsCondition,
        )
        .leftJoinAndSelect('secondStandards.course', 'secondCourse')
        .leftJoinAndSelect('secondStandards.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect(
          'secondStandards.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('lecturer.academicCredential', 'academicCredential')
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Query riêng để lấy LectureInvitationMoney
      const lectureInvitationMoneys =
        await this.lectureInvitationMoneyRepository
          .createQueryBuilder('money')
          .leftJoinAndSelect('money.educationalSystem', 'educationalSystem')
          .leftJoinAndSelect('money.academicCredential', 'academicCredential')
          .getMany();

      // Query contract numbers với filter đầy đủ (semester, academicYearId, educationalSystemId)
      let contractNumbersQuery = this.contractNumberRepository
        .createQueryBuilder('contract')
        .where('contract.visiting_lecturer_id IN (:...lecturerIds)', {
          lecturerIds,
        });

      if (filters.academicYearId) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.academic_year_id = :academicYearId',
          { academicYearId: filters.academicYearId },
        );
      }

      if (filters.semester) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.semester = :semester',
          { semester: filters.semester },
        );
      }

      if (filters.educationalSystemId) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.educational_system_id = :educationalSystemId',
          { educationalSystemId: filters.educationalSystemId },
        );
      }

      const contractNumbers = await contractNumbersQuery.getMany();

      // Tạo Map để lookup contract number theo lecturerId và educationalSystemId
      const contractNumbersMap = new Map<string, ContractNumberEntity>();
      for (const contractNumber of contractNumbers) {
        const key = `${contractNumber.visitingLecturerId}|${contractNumber.educationalSystemId}`;
        contractNumbersMap.set(key, contractNumber);
      }

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(
        lecturersWithStandards.map((l) => [l.id, l]),
      );
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
          },
        ]),
      );

      const contractsData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapContractData(
            lecturer,
            calculatedFields,
            lectureInvitationMoneys,
            contractNumbersMap,
          );
        })
        .filter((item) => item !== null);

      if (
        !contractsData ||
        contractsData.length === 0 ||
        !Array.isArray(contractsData)
      ) {
        throw new BadRequestException(
          'Không tìm thấy hợp đồng nào để xuất! Lỗi hoặc bạn không có quyền thực hiện hành động này.',
        );
      }

      // Tạo stream zip để trả về
      const archive = archiver('zip', {
        zlib: { level: 9 },
      });

      // Xử lý lỗi cho stream của archiver
      archive.on('error', (err) => {
        throw new BadRequestException(err.message);
      });
      const contractForms = new Map<string, Buffer>();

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
              contractForms.set(
                eduSystem.contractForm.fileName,
                templateBuffer,
              );
            }

            // --- Tính toán ---
            const totalMoney = eduSystem.totalMoney || 0;
            const taxAmount = totalMoney * 0.1;
            const netAmount = totalMoney - taxAmount;

            const templateData = {
              Tại_đâu_xuất_hợp_đồng:
                filters.where || 'Học viện Kỹ thuật Mật mã',
              Ngày_bắt_đầu: this.formatDate(contractData.startDate),
              Số_hợp_đồng: this.formatContractNumber(
                eduSystem.contractNumber,
                eduSystem.firstCharacter,
                eduSystem.lastCharacter,
              ),
              Kỳ: filters.semester || '',
              Danh_xưng: this.getTitle(contractData.gender),
              Họ_và_tên: contractData.fullName || '',
              Chức_vụ: contractData.position || '',
              Địa_chỉ_theo_CCCD: contractData.citizenIdAddress || '',
              CCCD: contractData.citizenId || '',
              Ngày_cấp: this.formatDate(contractData.citizenIdIssueDate),
              Nơi_cấp: contractData.citizenIdIssuePlace || '',
              Nơi_công_tác: contractData.workPlace || '',
              Mã_số_thuế: contractData.taxCode || '',
              Số_tài_khoản: contractData.bankAccount || '',
              Tại_ngân_hàng: this.formatBankInfo(
                contractData.bankName,
                contractData.bankBranch,
              ),
              Cấp_bậc: contractData.academicCredential?.name || '',
              Hệ_số_lương: contractData.salaryCoefficient
                ? Number(contractData.salaryCoefficient).toFixed(2)
                : '0.00',
              Điện_thoại: contractData.phone || '',
              Email: contractData.email || '',
              Thời_gian_thực_hiện: `${this.formatDate(contractData.startDate)} - ${this.formatDate(contractData.endDate)}`,
              Số_tiết: eduSystem.totalStandardHours
                ? Number(eduSystem.totalStandardHours).toFixed(2)
                : '0.00',
              Mức_tiền: this.formatMoney(eduSystem.money || 0),
              Tiền_text: this.formatMoney(totalMoney),
              Bằng_chữ_số_tiền: this.numberToVietnameseWords(totalMoney),
              Tiền_thuế_Text: this.formatMoney(taxAmount),
              Tiền_thực_nhận_Text: this.formatMoney(netAmount),
              Bằng_chữ_của_thực_nhận: this.numberToVietnameseWords(netAmount),
              Ngày_kết_thúc: this.formatDate(contractData.endDate),
              Số_thanh_lý: this.formatContractNumber(
                eduSystem.liquidationNumber,
                eduSystem.firstCharacter,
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

            // Add file vào archive
            archive.append(buffer, { name: fileName });
          } catch (err) {
            this.logger.error(
              `Lỗi khi xử lý hợp đồng cho ${contractData.fullName} - hệ ${eduSystem.educationLevels}`,
              err,
            );
            continue;
          }
        }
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
      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }

      if (!isAdmin) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id IN (:...facultyDepartmentIds)',
          {
            facultyDepartmentIds: permission.scope,
          },
        );
      }

      // Build WHERE conditions cho visiting standards (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.semester) {
        filterConditions.push('semester = :semester');
        whereParams.semester = filters.semester;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 visiting standard match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_standards vs1 
          WHERE vs1.first_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_standards vs2 
          WHERE vs2.second_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), làm tròn 2 chữ số, 100% nếu không
      // Second lecturer: tổng trừ đi phần 70% đã làm tròn của first lecturer
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) 
              THEN ROUND(CAST(vs1.standard_hours AS DECIMAL) * 0.7, 2)
              ELSE CAST(vs1.standard_hours AS DECIMAL)
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL) - ROUND(CAST(vs2.standard_hours AS DECIMAL) * 0.7, 2)
          )
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Add calculated fields
      baseQuery.addSelect(totalStandardHoursSubquery, 'total_standard_hours');

      // Get paginated IDs
      const paginatedResults = await baseQuery.getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        throw new NotFoundException('Không tìm thấy giảng viên nào để xuất');
      }

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết visiting standards với LEFT JOIN và WHERE
      // Với TypeORM QueryBuilder, sử dụng camelCase cho entity properties
      const firstStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstStandards.academicYearId')
                  .replace('semester', 'firstStandards.semester')
                  .replace(
                    'educational_system_id',
                    'firstStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const secondStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondStandards.academicYearId')
                  .replace('semester', 'secondStandards.semester')
                  .replace(
                    'educational_system_id',
                    'secondStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const lecturersWithStandards = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingStandards',
          'firstStandards',
          firstStandardsCondition,
        )
        .leftJoinAndSelect('firstStandards.course', 'firstCourse')
        .leftJoinAndSelect('firstStandards.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'firstStandards.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect(
          'lecturer.secondVisitingStandards',
          'secondStandards',
          secondStandardsCondition,
        )
        .leftJoinAndSelect('secondStandards.course', 'secondCourse')
        .leftJoinAndSelect('secondStandards.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect(
          'secondStandards.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('lecturer.academicCredential', 'academicCredential')
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Query riêng để lấy LectureInvitationMoney
      const lectureInvitationMoneys =
        await this.lectureInvitationMoneyRepository
          .createQueryBuilder('money')
          .leftJoinAndSelect('money.educationalSystem', 'educationalSystem')
          .leftJoinAndSelect('money.academicCredential', 'academicCredential')
          .getMany();

      // Query contract numbers với filter đầy đủ (semester, academicYearId, educationalSystemId)
      let contractNumbersQuery = this.contractNumberRepository
        .createQueryBuilder('contract')
        .where('contract.visiting_lecturer_id IN (:...lecturerIds)', {
          lecturerIds,
        });

      if (filters.academicYearId) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.academic_year_id = :academicYearId',
          { academicYearId: filters.academicYearId },
        );
      }

      if (filters.semester) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.semester = :semester',
          { semester: filters.semester },
        );
      }

      if (filters.educationalSystemId) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.educational_system_id = :educationalSystemId',
          { educationalSystemId: filters.educationalSystemId },
        );
      }

      const contractNumbers = await contractNumbersQuery.getMany();

      // Tạo Map để lookup contract number theo lecturerId và educationalSystemId
      const contractNumbersMap = new Map<string, ContractNumberEntity>();
      for (const contractNumber of contractNumbers) {
        const key = `${contractNumber.visitingLecturerId}|${contractNumber.educationalSystemId}`;
        contractNumbersMap.set(key, contractNumber);
      }

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(
        lecturersWithStandards.map((l) => [l.id, l]),
      );
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
          },
        ]),
      );

      const contractsData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapContractData(
            lecturer,
            calculatedFields,
            lectureInvitationMoneys,
            contractNumbersMap,
          );
        })
        .filter((item) => item !== null);

      if (
        !contractsData ||
        contractsData.length === 0 ||
        !Array.isArray(contractsData)
      ) {
        throw new BadRequestException('Không tìm thấy hợp đồng nào để xuất');
      }

      const contractForms = new Map<string, Buffer>();

      for (const contractData of contractsData) {
        for (const eduSystem of contractData.educationalSystems || []) {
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

          // --- Tính toán ---
          const totalMoney = eduSystem.totalMoney || 0;
          const taxAmount = totalMoney * 0.1;
          const netAmount = totalMoney - taxAmount;

          const templateData = {
            Tại_đâu_xuất_hợp_đồng: 'Học viện Kỹ thuật Mật mã',
            Ngày_bắt_đầu: this.formatDate(contractData.startDate),
            Số_hợp_đồng: this.formatContractNumber(
              eduSystem.contractNumber,
              eduSystem.firstCharacter,
              eduSystem.lastCharacter,
            ),
            Kỳ: filters.semester || '',
            Danh_xưng: this.getTitle(contractData.gender),
            Họ_và_tên: contractData.fullName || '',
            Chức_vụ: contractData.position || '',
            Địa_chỉ_theo_CCCD: contractData.citizenIdAddress || '',
            CCCD: contractData.citizenId || '',
            Ngày_cấp: this.formatDate(contractData.citizenIdIssueDate),
            Nơi_cấp: contractData.citizenIdIssuePlace || '',
            Nơi_công_tác: contractData.workPlace || '',
            Mã_số_thuế: contractData.taxCode || '',
            Số_tài_khoản: contractData.bankAccount || '',
            Tại_ngân_hàng: this.formatBankInfo(
              contractData.bankName,
              contractData.bankBranch,
            ),
            Cấp_bậc: contractData.academicCredential?.name || '',
            Hệ_số_lương: contractData.salaryCoefficient
              ? Number(contractData.salaryCoefficient).toFixed(2)
              : '0.00',
            Điện_thoại: contractData.phone || '',
            Email: contractData.email || '',
            Thời_gian_thực_hiện: `${this.formatDate(contractData.startDate)} - ${this.formatDate(contractData.endDate)}`,
            Số_tiết: eduSystem.totalStandardHours
              ? Number(eduSystem.totalStandardHours).toFixed(2)
              : '0.00',
            Mức_tiền: this.formatMoney(eduSystem.money || 0),
            Tiền_text: this.formatMoney(totalMoney),
            Bằng_chữ_số_tiền: this.numberToVietnameseWords(totalMoney),
            Tiền_thuế_Text: this.formatMoney(taxAmount),
            Tiền_thực_nhận_Text: this.formatMoney(netAmount),
            Bằng_chữ_của_thực_nhận: this.numberToVietnameseWords(netAmount),
            Ngày_kết_thúc: this.formatDate(contractData.endDate),
            Số_thanh_lý: this.formatContractNumber(
              eduSystem.liquidationNumber,
              eduSystem.firstCharacter,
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
          const fileName = `HopDong_${new Date().toISOString()}_${contractData.citizenId}.docx`;

          // Upload file lên MinIO
          const uploadResponse = await this.uploadToMinio(
            buffer,
            fileName,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            fileName,
            this.bucketNameTemp,
          );

          return {
            fileName: uploadResponse,
            url: uploadResponse,
            fileType: 'document',
            mimeType:
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            originalName: fileName,
            size: buffer.length,
            uploadedAt: new Date(),
          };
        }
      }

      // Nếu không có hợp đồng nào được tạo hoặc upload, ném lỗi rõ ràng
      throw new BadRequestException(
        'Không thể tạo hợp đồng! Lỗi hoặc bạn không có quyền thực hiện hành động này',
      );
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khi tạo xuất hợp đồng:', error);
      throw new BadRequestException(
        'Không thể tạo xuất hợp đồng! Lỗi hoặc bạn không có quyền thực hiện hành động này',
      );
    }
  }

  private cleanText(text?: string) {
    if (!text) return '';

    return text
      .replace(/-/g, ' ') // đổi tất cả dấu '-' thành khoảng trắng
      .replace(/\s+/g, ' ') // gom nhiều khoảng trắng thành 1
      .trim(); // bỏ khoảng trắng đầu/cuối
  }

  private ensurePrefix(text: string, prefix: string) {
    const lower = text.toLowerCase();
    const lowerPrefix = prefix.toLowerCase();

    // nếu đã bắt đầu bằng "ngân hàng" hoặc "chi nhánh" rồi thì giữ nguyên
    if (lower.startsWith(lowerPrefix)) return text;

    return `${prefix} ${text}`;
  }

  private formatBankInfo(bankName?: string, bankBranch?: string) {
    let name = this.cleanText(bankName);
    let branch = this.cleanText(bankBranch);

    if (name) {
      name = this.ensurePrefix(name, 'Ngân hàng');
    }

    if (branch) {
      branch = this.ensurePrefix(branch, 'Chi nhánh');
    }

    return name ? `${name}${branch ? ' - ' + branch : ''}` : '';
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
        const taxAmount = totalMoney * 0.1;
        const netAmount = totalMoney - taxAmount;
        const amount = isAfterTax ? netAmount : totalMoney;

        // Format số hợp đồng với ký tự đầu/cuối
        const contractNumberFormatted = this.formatContractNumber(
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
          this.formatBankInfo(contractData.bankName, contractData.bankBranch),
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
        const taxAmount = totalMoney * 0.1;
        const netAmount = totalMoney - taxAmount;

        // Format số hợp đồng với ký tự đầu/cuối
        const contractNumberFormatted = this.formatContractNumber(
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
          this.formatDate(contractData.citizenIdIssueDate),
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
    const totalInWords = this.numberToVietnameseWords(totalAmount);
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
