import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import { Client } from 'minio';
import * as path from 'path';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { Repository } from 'typeorm';
import { QuerySupportingAppendixExportDto } from '../visiting-lecturer.dto';

export interface SupportingAppendixExportResult {
  archive: archiver.Archiver;
  filename: string;
  metadata: {
    totalFiles: number;
    totalLecturers: number;
    size: number;
  };
}

@Injectable()
export class SupportingAppendixExportService {
  private readonly logger = new Logger(SupportingAppendixExportService.name);
  private readonly bucketName: string;

  constructor(
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectMinio() private readonly minioClient: Client,
    private readonly configService: ConfigService,
  ) {
    this.bucketName = this.configService.get('MINIO_BUCKET_NAME');
  }

  /**
   * Export Supporting Appendix - Xuất phụ lục minh chứng giảng viên mời
   * 1. Lấy danh sách giảng viên có profileFile với filter theo Standards
   * 2. Download từng file từ MinIO và zip lại
   * 3. Trả về stream để download
   */
  async exportSupportingAppendix(
    queryDto: QuerySupportingAppendixExportDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<SupportingAppendixExportResult> {
    if (
      queryDto.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(queryDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền xuất phụ lục minh chứng giảng viên mời ở khoa này',
      );
    }
    // 1. Lấy danh sách giảng viên có profileFile với filter theo logic getClassStatsByVisitingLecturer
    const lecturers = await this.getLecturersWithFilters(
      queryDto,
      permission,
      isAdmin,
    );

    if (lecturers.length === 0) {
      throw new NotFoundException(
        'Không có hồ sơ minh chứng nào của giảng viên mời để xuất',
      );
    }

    // 2. Chuẩn bị danh sách files để download
    const filesToExport = lecturers
      .map((lecturer) => {
        const file = lecturer.profileFile;
        if (!file || !file.fileName) {
          return null;
        }
        return {
          objectKey: file.fileName,
          originalName: file.originalName || `${lecturer.code}.pdf`,
          lecturerCode: lecturer.code,
          lecturerName: lecturer.fullName,
          lecturerFacultyDepartmentCode: lecturer.facultyDepartment.code,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (filesToExport.length === 0) {
      throw new NotFoundException(
        'Không có file minh chứng .docx hợp lệ để xuất',
      );
    }

    this.logger.log(
      `📦 Bắt đầu export ${filesToExport.length} file minh chứng từ ${lecturers.length} giảng viên mời`,
    );

    const {
      academicYearId,
      semester = 'Tất cả các học kỳ',
      educationalSystemId,
    } = queryDto || {};

    // academicYear
    const academicYearEntity = await this.academicYearRepository
      .createQueryBuilder('academicYear')
      .select(['academicYear.yearCode'])
      .where('academicYear.id = :academicYearId', { academicYearId })
      .getOne();

    const academicYear = academicYearEntity?.yearCode || 'Tất cả năm học';

    // educationalSystem
    const educationalSystemEntity = await this.educationalSystemRepository
      .createQueryBuilder('educationalSystem')
      .select([
        'educationalSystem.educationLevels',
        'educationalSystem.tuitions',
      ])
      .where('educationalSystem.id = :educationalSystemId', {
        educationalSystemId,
      })
      .getOne();

    const educationalSystem = educationalSystemEntity
      ? `${educationalSystemEntity.educationLevels} ${educationalSystemEntity.tuitions}`
      : 'Tất cả hệ đào tạo';

    const parts = [academicYear, semester, educationalSystem];

    const normalize = (str: string) =>
      str
        .normalize('NFD') // tách dấu
        .replace(/[\u0300-\u036f]/g, '') // xóa dấu
        .replace(/Đ/g, 'D') // Đ → D
        .replace(/đ/g, 'd') // đ → d
        .replace(/\s+/g, '-') // khoảng trắng → -
        .toLowerCase();

    const zipFileName = `Phu-luc-minh-chung-giang-vien-moi-${parts.map(normalize).join('-')}.zip`;

    // 4. Tạo zip file từ các file trên MinIO
    const archive = await this.createZipFromMinioFiles(filesToExport);

    return {
      archive,
      filename: zipFileName,
      metadata: {
        totalFiles: filesToExport.length,
        totalLecturers: new Set(filesToExport.map((f) => f.lecturerCode)).size,
        size: archive.pointer(),
      },
    };
  }

  /**
   * Lấy danh sách giảng viên có profileFile với filter theo logic getClassStatsByVisitingLecturer
   * Logic: Query VisitingLecturerEntity với join với StandardEntity thông qua firstVisitingLecturerId hoặc secondVisitingLecturerId
   */
  private async getLecturersWithFilters(
    queryDto: QuerySupportingAppendixExportDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<VisitingLecturerEntity[]> {
    const {
      visitingLecturerId,
      facultyDepartmentId,
      academicYearId,
      semester,
      educationalSystemId,
    } = queryDto || {};

    const queryBuilder = this.visitingLecturerRepository
      .createQueryBuilder('lecturer')
      .where('lecturer.profileFile IS NOT NULL')
      .leftJoin('lecturer.facultyDepartment', 'facultyDepartment')
      .select([
        'lecturer.id',
        'lecturer.code',
        'lecturer.fullName',
        'lecturer.profileFile',
        'facultyDepartment.code',
      ])
      .orderBy('lecturer.code', 'ASC');

    if (!isAdmin) {
      queryBuilder.andWhere(
        'lecturer.faculty_department_id IN (:...facultyDepartmentIds)',
        {
          facultyDepartmentIds: facultyDepartmentId
            ? [facultyDepartmentId]
            : permission.scope,
        },
      );
    } else {
      if (facultyDepartmentId) {
        queryBuilder.andWhere(
          'lecturer.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId,
          },
        );
      }
    }

    // Filter theo visitingLecturerId
    if (visitingLecturerId) {
      queryBuilder.andWhere('lecturer.id = :visitingLecturerId', {
        visitingLecturerId,
      });
    }

    // Join với StandardEntity thông qua firstVisitingLecturerId hoặc secondVisitingLecturerId
    // Logic: giảng viên mời có thể là firstVisitingLecturer hoặc secondVisitingLecturer trong Standard
    // Sử dụng EXISTS để kiểm tra giảng viên có trong Standards với điều kiện academicYearId và semester
    const existsConditions: string[] = [];
    const parameters: any = {};

    // Điều kiện cho firstVisitingLecturer
    let firstCondition = `EXISTS (
      SELECT 1 FROM tbl_standards s1 
      WHERE s1.first_visiting_lecturer_id = lecturer.id
      AND s1.id IS NOT NULL`;
    if (academicYearId) {
      firstCondition += ' AND s1.academic_year_id = :academicYearId';
      parameters.academicYearId = academicYearId;
    }
    if (semester) {
      firstCondition += ' AND s1.semester = :semester';
      parameters.semester = semester;
    }
    if (educationalSystemId) {
      firstCondition += ' AND s1.educational_system_id = :educationalSystemId';
      parameters.educationalSystemId = educationalSystemId;
    }
    firstCondition += ')';
    existsConditions.push(firstCondition);

    // Điều kiện cho secondVisitingLecturer
    let secondCondition = `EXISTS (
      SELECT 1 FROM tbl_standards s2 
      WHERE s2.second_visiting_lecturer_id = lecturer.id
      AND s2.id IS NOT NULL`;
    if (academicYearId) {
      secondCondition += ' AND s2.academic_year_id = :academicYearId';
      // Không cần set lại parameter vì đã set ở trên
    }
    if (semester) {
      secondCondition += ' AND s2.semester = :semester';
      // Không cần set lại parameter vì đã set ở trên
    }
    if (educationalSystemId) {
      secondCondition += ' AND s2.educational_system_id = :educationalSystemId';
    }
    secondCondition += ')';
    existsConditions.push(secondCondition);

    queryBuilder.andWhere(`(${existsConditions.join(' OR ')})`);

    // Set parameters nếu có
    if (Object.keys(parameters).length > 0) {
      queryBuilder.setParameters(parameters);
    }

    return await queryBuilder.getMany();
  }

  /**
   * Tạo zip file từ các file trên MinIO
   * Tất cả file docx được đặt trực tiếp trong root của zip
   */
  private async createZipFromMinioFiles(
    files: Array<{
      objectKey: string;
      originalName: string;
      lecturerCode: string;
      lecturerName: string;
      lecturerFacultyDepartmentCode: string;
    }>,
  ) {
    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (err) => {
      throw new BadRequestException(`Không thể tạo zip: ${err.message}`);
    });
    try {
      const BATCH_SIZE = 10;

      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        const batch = files.slice(i, i + BATCH_SIZE);

        const results = await Promise.allSettled(
          batch.map(async (file) => {
            try {
              // Download file từ MinIO
              const objectStream = await this.minioClient.getObject(
                this.bucketName,
                file.objectKey,
              );

              const ext = path.extname(file.originalName);
              const finalZipEntryName = `${file.lecturerFacultyDepartmentCode}_${file.lecturerName}_${file.lecturerCode}${ext}`;

              // Append file vào zip
              archive.append(objectStream, { name: finalZipEntryName });

              this.logger.log(`✅ Đã thêm file vào zip: ${finalZipEntryName}`);
              return { success: true, file: finalZipEntryName };
            } catch (error: any) {
              this.logger.warn(
                `⚠️ Không thể download file ${file.objectKey}: ${error.message}`,
              );
              return {
                success: false,
                file: file.objectKey,
                error: error.message,
              };
            }
          }),
        );

        // Log kết quả batch
        const succeeded = results.filter(
          (r) => r.status === 'fulfilled' && r.value.success,
        ).length;
        const failed = results.filter(
          (r) => r.status === 'fulfilled' && !r.value.success,
        ).length;

        this.logger.log(
          `📦 Batch ${Math.floor(i / BATCH_SIZE) + 1}: ${succeeded} thành công, ${failed} thất bại`,
        );
      }

      this.logger.log(`✅ Hoàn thành xử lý ${files.length} files`);
    } catch (error: any) {
      throw new BadRequestException(`Không thể tạo zip: ${error.message}`);
    }

    return archive;
  }

  /**
   * Làm sạch tên file/folder để tránh lỗi trên Windows
   */
  private safeSegment(value: string): string {
    return value
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
