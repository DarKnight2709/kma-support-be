import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import { mkdirSync } from 'fs';
import { Client } from 'minio';
import * as path from 'path';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { Repository } from 'typeorm';
import { QuerySupportingAppendixExportProjectDto } from '../project.dto';

export interface SupportingAppendixExportProjectResult {
  archive: archiver.Archiver;
  filename: string;
  metadata: {
    totalFiles: number;
    totalLecturers: number;
    size: number;
  };
}

@Injectable()
export class SupportingAppendixExportProjectService {
  private readonly logger = new Logger(
    SupportingAppendixExportProjectService.name,
  );
  private readonly bucketName: string;
  private readonly tempRoot: string;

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
    this.tempRoot = path.join(process.cwd(), 'temp-export');
    this.initiateTempExportFolder();
  }

  /**
   * Khởi tạo thư mục tạm cho export
   */
  private initiateTempExportFolder(): void {
    try {
      mkdirSync(this.tempRoot, { recursive: true });
      this.logger.log(`✅ Thư mục temp-export sẵn sàng: ${this.tempRoot}`);
    } catch (error: any) {
      this.logger.error(
        `❌ Lỗi khi tạo thư mục temp-export: ${error.message}`,
        error.stack,
      );
      throw new Error(`Không thể tạo thư mục temp-export: ${error.message}`);
    }
  }

  /**
   * Export Supporting Appendix - Xuất phụ lục minh chứng đồ án
   * 1. Lấy danh sách giảng viên mời có profileFile với filter theo Projects
   * 2. Download từng file từ MinIO và zip lại
   * 3. Trả về stream để download
   */
  async exportSupportingAppendix(
    queryDto?: QuerySupportingAppendixExportProjectDto,
  ): Promise<SupportingAppendixExportProjectResult> {
    // 1. Lấy danh sách giảng viên có profileFile với filter theo Projects
    const lecturers = await this.getLecturersWithFilters(queryDto);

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
      projectBatch = 'Tất cả các đợt',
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

    const parts = [academicYear, `Dot-${projectBatch}`, educationalSystem];

    const normalize = (str: string) =>
      str
        .normalize('NFD') // tách dấu
        .replace(/[\u0300-\u036f]/g, '') // xóa dấu
        .replace(/Đ/g, 'D') // Đ → D
        .replace(/đ/g, 'd') // đ → d
        .replace(/\s+/g, '-') // khoảng trắng → -
        .toLowerCase();

    const zipFileName = `Phu-luc-minh-chung-do-an-${parts.map(normalize).join('-')}.zip`;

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
   * Lấy danh sách giảng viên mời có profileFile với filter theo Projects
   */
  private async getLecturersWithFilters(
    queryDto?: QuerySupportingAppendixExportProjectDto,
  ): Promise<VisitingLecturerEntity[]> {
    const {
      visitingLecturerId,
      facultyDepartmentId,
      academicYearId,
      projectBatch,
      educationalSystemId,
    } = queryDto || {};

    const queryBuilder = this.visitingLecturerRepository
      .createQueryBuilder('lecturer')
      .where('lecturer.profileFile IS NOT NULL')
      .select([
        'lecturer.id',
        'lecturer.code',
        'lecturer.fullName',
        'lecturer.profileFile',
      ])
      .orderBy('lecturer.code', 'ASC');

    // Filter theo facultyDepartmentId
    if (facultyDepartmentId) {
      queryBuilder.andWhere(
        'lecturer.faculty_department_id = :facultyDepartmentId',
        {
          facultyDepartmentId,
        },
      );
    }

    // Filter theo visitingLecturerId
    if (visitingLecturerId) {
      queryBuilder.andWhere('lecturer.id = :visitingLecturerId', {
        visitingLecturerId,
      });
    }

    // Build filter conditions for projects
    const whereParams: any = { isPublished: true };
    const filterConditions: string[] = ['project.is_published = :isPublished'];

    if (academicYearId) {
      filterConditions.push('project.academic_year_id = :academicYearId');
      whereParams.academicYearId = academicYearId;
    }

    if (projectBatch !== undefined) {
      filterConditions.push('project.project_batch = :projectBatch');
      whereParams.projectBatch = projectBatch;
    }

    if (educationalSystemId) {
      filterConditions.push(
        'project.educational_system_id = :educationalSystemId',
      );
      whereParams.educationalSystemId = educationalSystemId;
    }

    const filterWhereClause = filterConditions.join(' AND ');

    // Filter theo projects: giảng viên phải có ít nhất 1 project match filter
    queryBuilder.andWhere(
      `(EXISTS (
        SELECT 1 FROM tbl_projects project
        WHERE project.first_visiting_lecturer_id = lecturer.id
        AND ${filterWhereClause}
      ) OR EXISTS (
        SELECT 1 FROM tbl_projects project
        WHERE project.second_visiting_lecturer_id = lecturer.id
        AND ${filterWhereClause}
      ))`,
      whereParams,
    );

    return queryBuilder.getMany();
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
    }>,
  ) {
    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (err) => {
      throw new BadRequestException(`Không thể tạo zip: ${err.message}`);
    });
    try {
      // Set để theo dõi tên file đã sử dụng và tránh trùng lặp
      const usedFileNames = new Set<string>();

      for (const file of files) {
        try {
          // Download file từ MinIO
          const objectStream = await this.minioClient.getObject(
            this.bucketName,
            file.objectKey,
          );

          // Tạo tên file trong zip (chỉ dùng originalName, không có folder)
          // Làm sạch tên file để tránh ký tự không hợp lệ
          const cleanedName = this.safeSegment(file.originalName);
          const ext = path.extname(cleanedName);
          const nameWithoutExt = path.basename(cleanedName, ext);

          // Xử lý trùng tên file:
          // - Nếu tên file chưa được sử dụng, giữ nguyên
          // - Nếu đã trùng, thêm mã giảng viên vào tên file
          // - Nếu vẫn trùng (trường hợp hiếm), thêm số thứ tự
          let finalZipEntryName = cleanedName;

          // Nếu tên file đã được sử dụng, thêm mã giảng viên
          if (usedFileNames.has(finalZipEntryName)) {
            finalZipEntryName = `${nameWithoutExt}_${file.lecturerCode}${ext}`;
          }

          // Nếu tên file với mã giảng viên vẫn trùng (trường hợp hiếm), thêm số thứ tự
          let counter = 1;
          while (usedFileNames.has(finalZipEntryName)) {
            finalZipEntryName = `${nameWithoutExt}_${file.lecturerCode}_${counter}${ext}`;
            counter++;
          }

          // Đánh dấu tên file đã sử dụng
          usedFileNames.add(finalZipEntryName);

          // Append file vào zip (trực tiếp trong root, không có folder)
          archive.append(objectStream, { name: finalZipEntryName });

          this.logger.log(`✅ Đã thêm file vào zip: ${finalZipEntryName}`);
        } catch (error: any) {
          this.logger.warn(
            `⚠️ Không thể download file ${file.objectKey}: ${error.message}`,
          );
        }
      }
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
