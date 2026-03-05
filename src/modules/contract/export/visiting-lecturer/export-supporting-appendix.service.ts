import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import * as path from 'path';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { MinioService } from 'src/shared/services/minio.service';
import { Readable } from 'stream';
import { DataSource, Repository } from 'typeorm';
import { ExportSupportingAppendixDto } from '../../contract.dto';
import { SemesterEntity } from '../../../../database/entities/semester.entity';
import { extractSemesterIds } from '../../../../shared/utils/extractSemesterIds';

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
export class ExportSupportingAppendixService {
  private readonly logger = new Logger(ExportSupportingAppendixService.name);
  private readonly bucketName: string;

  constructor(
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    private readonly minioService: MinioService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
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
    queryDto: ExportSupportingAppendixDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<SupportingAppendixExportResult> {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục minh chứng giảng viên mời ở khoa này');
    }

    const { semesterIds } = await extractSemesterIds(queryDto.semesterId, this.dataSource);
    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithStandards(
      {
        ...queryDto,
        semesterId: semesterIds,
        facultyDepartmentId: queryDto.facultyDepartmentId
          ? queryDto.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
        isVisitingLecturerApproved: true,
      },
      {
        includeProfileFile: true,
        onlyOfficeApproved: true,
      },
    );

    if (lecturers.length === 0) {
      throw new NotFoundException('Không có hồ sơ minh chứng nào của giảng viên mời để xuất');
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
      throw new NotFoundException('Không có file minh chứng .docx hợp lệ để xuất');
    }

    this.logger.log(`📦 Bắt đầu export ${filesToExport.length} file minh chứng từ ${lecturers.length} giảng viên mời`);

    const { academicYearId, semesterId, educationalSystemId } = queryDto || {};

    // academicYear
    const academicYearEntity = await this.academicYearRepository
      .createQueryBuilder('academicYear')
      .select(['academicYear.yearCode'])
      .where('academicYear.id = :academicYearId', { academicYearId })
      .getOne();

    const academicYear = academicYearEntity?.yearCode || '';

    // semester
    const semesterEntity = await this.semesterRepository
      .createQueryBuilder('semester')
      .select(['semester.name'])
      .andWhere('semester.id = :semesterId', { semesterId })
      .getOne();

    const semester = semesterEntity?.name || '';

    // educationalSystem
    const educationalSystemEntity = await this.educationalSystemRepository
      .createQueryBuilder('educationalSystem')
      .select(['educationalSystem.educationLevels', 'educationalSystem.tuitions'])
      .where('educationalSystem.id = :educationalSystemId', {
        educationalSystemId,
      })
      .getOne();

    const educationalSystem = educationalSystemEntity
      ? `${educationalSystemEntity.educationLevels} ${educationalSystemEntity.tuitions}`
      : '';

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
              // Download file từ MinIO thông qua MinioService
              const buffer = await this.minioService.getFile(file.objectKey, this.bucketName);
              if (!buffer) {
                this.logger.warn(`⚠️ Không thể download file ${file.objectKey}: buffer null`);
                return {
                  success: false,
                  file: file.objectKey,
                  error: 'Buffer is null',
                };
              }

              const objectStream = Readable.from(buffer);

              const ext = path.extname(file.originalName);
              const finalZipEntryName = `${file.lecturerFacultyDepartmentCode}_${file.lecturerName}_${file.lecturerCode}${ext}`;

              // Append file vào zip
              archive.append(objectStream, { name: finalZipEntryName });

              this.logger.log(`✅ Đã thêm file vào zip: ${finalZipEntryName}`);
              return { success: true, file: finalZipEntryName };
            } catch (error: any) {
              this.logger.warn(`⚠️ Không thể download file ${file.objectKey}: ${error.message}`);
              return {
                success: false,
                file: file.objectKey,
                error: error.message,
              };
            }
          }),
        );

        // Log kết quả batch
        const succeeded = results.filter((r) => r.status === 'fulfilled' && r.value.success).length;
        const failed = results.filter((r) => r.status === 'fulfilled' && !r.value.success).length;

        this.logger.log(`📦 Batch ${Math.floor(i / BATCH_SIZE) + 1}: ${succeeded} thành công, ${failed} thất bại`);
      }

      this.logger.log(`✅ Hoàn thành xử lý ${files.length} files`);
    } catch (error: any) {
      throw new BadRequestException(`Không thể tạo zip: ${error.message}`);
    }

    return archive;
  }
}
