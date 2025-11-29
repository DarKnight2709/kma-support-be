import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import Docxtemplater from 'docxtemplater';
import * as ExcelJS from 'exceljs';
import { Client } from 'minio';
import PizZip from 'pizzip';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import {
  ContractNumberEntity,
  ContractNumberType,
} from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { Tuitions } from 'src/shared/enums/tuitions.enum';
import { ConfigService } from 'src/shared/services/config.service';
import Stream from 'stream';
import { Repository } from 'typeorm';
import {
  ExportProjectContractsDto,
  PreviewContractProjectDto,
} from './project.dto';

@Injectable()
export class ProjectContractFormService {
  private readonly logger = new Logger(ProjectContractFormService.name);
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
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
    this.bucketNameTemp =
      this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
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
   * Tính số tiết chuẩn cho project dựa trên hệ đào tạo
   */
  private getProjectStandardHours(
    educationalSystem?: EducationalSystemEntity | null,
  ): number {
    if (!educationalSystem) return 25;

    // Cao học = 35 tiết, Đại học = 25 tiết
    if (educationalSystem.tuitions === Tuitions.GraduateSchool) {
      return 35;
    }

    return 25;
  }

  /**
   * Tạo file ZIP chứa các hợp đồng đồ án
   */
  async generateContractsZip(filters: ExportProjectContractsDto) {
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
      if (filters.facultyDepartmentId) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId: filters.facultyDepartmentId,
          },
        );
      }

      // Build WHERE conditions cho projects (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.projectBatch) {
        filterConditions.push('project_batch = :projectBatch');
        whereParams.projectBatch = filters.projectBatch;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }
      // Only get published projects
      filterConditions.push('is_published = true');

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 project match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_projects p1 
          WHERE p1.first_visiting_lecturer_id = lecturer.id 
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_projects p2 
          WHERE p2.second_visiting_lecturer_id = lecturer.id 
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 60% nếu có second lecturer, 100% nếu không
      // Second lecturer: 40%
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es1.tuitions = '${Tuitions.GraduateSchool}' THEN
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 35 * 0.6
                  ELSE 35
                END
              ELSE
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 25 * 0.6
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON es1.id = p1.educational_system_id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es2.tuitions = '${Tuitions.GraduateSchool}' THEN 35 * 0.4
              ELSE 25 * 0.4
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON es2.id = p2.educational_system_id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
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

      // Query để lấy chi tiết projects với LEFT JOIN và WHERE
      const firstProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstProjects.academicYearId')
                  .replace('project_batch', 'firstProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'firstProjects.educationalSystemId',
                  )
                  .replace('is_published', 'firstProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND firstProjects.isFirstVisitingLecturer = true'
          : 'firstProjects.isFirstVisitingLecturer = true';

      const secondProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondProjects.academicYearId')
                  .replace('project_batch', 'secondProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'secondProjects.educationalSystemId',
                  )
                  .replace('is_published', 'secondProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND secondProjects.isSecondVisitingLecturer = true'
          : 'secondProjects.isSecondVisitingLecturer = true';

      const lecturersWithProjects = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingProjects',
          'firstProjects',
          firstProjectsCondition,
        )
        .leftJoinAndSelect(
          'firstProjects.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect('firstProjects.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'lecturer.secondVisitingProjects',
          'secondProjects',
          secondProjectsCondition,
        )
        .leftJoinAndSelect(
          'secondProjects.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('secondProjects.academicYear', 'secondAcademicYear')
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

      // Query contract numbers với filter đầy đủ (projectBatch, academicYearId, educationalSystemId)
      let contractNumbersQuery = this.contractNumberRepository
        .createQueryBuilder('contract')
        .where('contract.visiting_lecturer_id IN (:...lecturerIds)', {
          lecturerIds,
        })
        .andWhere('contract.type = :type', {
          type: ContractNumberType.PROJECT,
        });

      if (filters.academicYearId) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.academic_year_id = :academicYearId',
          { academicYearId: filters.academicYearId },
        );
      }

      if (filters.projectBatch) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.project_batch = :projectBatch',
          { projectBatch: filters.projectBatch },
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
      const lecturersMap = new Map(lecturersWithProjects.map((l) => [l.id, l]));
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
              Đợt: filters.projectBatch?.toString() || '',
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
              Ngành: contractData.facultyDepartment?.name || 'Không xác định',
              Khóa: eduSystem.lockKey || 'Không xác định',
              Khoá: eduSystem.lockKey || 'Không xác định',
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
            const fileName = `HopDong_DoAn_${contractData.fullName}_${contractData.citizenId}.docx`;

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

      // Trả về thêm thông tin về năm học, đợt đồ án, khoa, hệ đào tạo
      let yearCode = '';
      let projectBatch = '';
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
      if (filters.projectBatch) {
        projectBatch = filters.projectBatch.toString();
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
        projectBatch,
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
      this.logger.error('Lỗi khi tạo xuất hợp đồng đồ án:', error);
      throw new BadRequestException('Không thể tạo xuất hợp đồng đồ án');
    }
  }

  /**
   * Tạo file đồ án của 1 giảng viên rồi upload lên MinIO
   */
  async generateAndUploadContractForLecturer(
    filters: PreviewContractProjectDto,
  ) {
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

      // Build WHERE conditions cho projects (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.projectBatch) {
        filterConditions.push('project_batch = :projectBatch');
        whereParams.projectBatch = filters.projectBatch;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }
      // Only get published projects
      filterConditions.push('is_published = true');

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 project match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_projects p1 
          WHERE p1.first_visiting_lecturer_id = lecturer.id 
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_projects p2 
          WHERE p2.second_visiting_lecturer_id = lecturer.id 
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 60% nếu có second lecturer, 100% nếu không
      // Second lecturer: 40%
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es1.tuitions = '${Tuitions.GraduateSchool}' THEN
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 35 * 0.6
                  ELSE 35
                END
              ELSE
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 25 * 0.6
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON es1.id = p1.educational_system_id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es2.tuitions = '${Tuitions.GraduateSchool}' THEN 35 * 0.4
              ELSE 25 * 0.4
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON es2.id = p2.educational_system_id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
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

      // Query để lấy chi tiết projects với LEFT JOIN và WHERE
      const firstProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstProjects.academicYearId')
                  .replace('project_batch', 'firstProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'firstProjects.educationalSystemId',
                  )
                  .replace('is_published', 'firstProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND firstProjects.isFirstVisitingLecturer = true'
          : 'firstProjects.isFirstVisitingLecturer = true';

      const secondProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondProjects.academicYearId')
                  .replace('project_batch', 'secondProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'secondProjects.educationalSystemId',
                  )
                  .replace('is_published', 'secondProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND secondProjects.isSecondVisitingLecturer = true'
          : 'secondProjects.isSecondVisitingLecturer = true';

      const lecturersWithProjects = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingProjects',
          'firstProjects',
          firstProjectsCondition,
        )
        .leftJoinAndSelect(
          'firstProjects.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect('firstProjects.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'lecturer.secondVisitingProjects',
          'secondProjects',
          secondProjectsCondition,
        )
        .leftJoinAndSelect(
          'secondProjects.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('secondProjects.academicYear', 'secondAcademicYear')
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

      // Query contract numbers với filter đầy đủ (projectBatch, academicYearId, educationalSystemId)
      let contractNumbersQuery = this.contractNumberRepository
        .createQueryBuilder('contract')
        .where('contract.visiting_lecturer_id IN (:...lecturerIds)', {
          lecturerIds,
        })
        .andWhere('contract.type = :type', {
          type: ContractNumberType.PROJECT,
        });

      if (filters.academicYearId) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.academic_year_id = :academicYearId',
          { academicYearId: filters.academicYearId },
        );
      }

      if (filters.projectBatch) {
        contractNumbersQuery = contractNumbersQuery.andWhere(
          'contract.project_batch = :projectBatch',
          { projectBatch: filters.projectBatch },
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
      const lecturersMap = new Map(lecturersWithProjects.map((l) => [l.id, l]));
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
              Tại_đâu_xuất_hợp_đồng: 'Học viện Kỹ thuật Mật mã',
              Ngày_bắt_đầu: this.formatDate(contractData.startDate),
              Số_hợp_đồng: this.formatContractNumber(
                eduSystem.contractNumber,
                eduSystem.firstCharacter,
                eduSystem.lastCharacter,
              ),
              Đợt: filters.projectBatch?.toString() || '',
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
              Ngành: contractData.facultyDepartment?.name || 'Không xác định',
              Khóa: eduSystem.lockKey || 'Không xác định',
              Khoá: eduSystem.lockKey || 'Không xác định',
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
            const fileName = `HopDong_DoAn_${new Date().toISOString()}_${contractData.citizenId}.docx`;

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
          } catch (err) {
            this.logger.error(
              `Lỗi khi xử lý hợp đồng cho ${contractData.fullName} - hệ ${eduSystem.educationLevels}`,
              err,
            );
            continue;
          }
        }
      }

      throw new BadRequestException('Lỗi tạo hợp đồng');
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi khi tạo xuất hợp đồng đồ án:', error);
      throw new BadRequestException('Không thể tạo xuất hợp đồng đồ án');
    }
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
   * Tạo file Excel thống kê chuyển khoản (trước thuế hoặc sau thuế)
   */
  private async createTransferSummaryExcel(
    contractsData: any[],
    filters: ExportProjectContractsDto,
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
    const contentText = `Nội dung: Đợt ${filters.projectBatch || ''} năm học ${academicYearName}`;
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
    filters: ExportProjectContractsDto,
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
    const allProjects = [
      ...(lecturer.firstVisitingProjects || []),
      ...(lecturer.secondVisitingProjects || []),
    ];

    const startDate = Math.min(
      ...allProjects.map((proj) =>
        proj.startDate ? new Date(proj.startDate).getTime() : 0,
      ),
    );
    const endDate = Math.max(
      ...allProjects.map((proj) =>
        proj.endDate ? new Date(proj.endDate).getTime() : 0,
      ),
    );

    // Nhóm theo educationalSystem.id
    const groupedMap = new Map<string, any>();

    // Tính giờ cho first visiting lecturer (60% nếu có second lecturer, 100% nếu không)
    for (const project of lecturer.firstVisitingProjects || []) {
      if (!project.educationalSystem) continue;

      const eduSysId = project.educationalSystem.id;
      const contractForm = project.educationalSystem.contractForm;
      const hours = this.getProjectStandardHours(project.educationalSystem);
      const adjustedHours =
        project.secondVisitingLecturerId || project.secondLecturerId
          ? hours * 0.6
          : hours;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: project.educationalSystem.educationLevels,
          tuitions: project.educationalSystem.tuitions,
          totalStandardHours: adjustedHours,
          contractForm: contractForm,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += adjustedHours;
      }
    }

    // Tính giờ cho second visiting lecturer (40%)
    for (const project of lecturer.secondVisitingProjects || []) {
      if (!project.educationalSystem) continue;

      const eduSysId = project.educationalSystem.id;
      const contractForm = project.educationalSystem.contractForm;
      const hours = this.getProjectStandardHours(project.educationalSystem);
      const adjustedHours = hours * 0.4;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: project.educationalSystem.educationLevels,
          tuitions: project.educationalSystem.tuitions,
          totalStandardHours: adjustedHours,
          contractForm: contractForm,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += adjustedHours;
      }
    }

    // Lấy thông tin về khoá đào tạo từ studentCode
    const studentCodes = allProjects
      .map((project) => project.studentCode)
      .sort();

    const lockKey = studentCodes?.[0]?.substring(0, 4) || 'Không xác định';

    // Thêm thông tin money và contract number vào mỗi educational system
    const educationalSystemsWithMoney = Array.from(groupedMap.values()).map(
      (eduSys) => {
        // Tìm money phù hợp với educationalSystemId và academicCredentialId
        const matchedMoney = lectureInvitationMoneys.find(
          (money) => money.educationalSystemId === eduSys.educationalSystemId,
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
          lockKey: lockKey,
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
