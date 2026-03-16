import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import * as path from 'path';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { ConfigService } from 'src/shared/services/config.service';
import { MinioService } from 'src/shared/services/minio.service';
import { Readable } from 'stream';
import { DataSource, Repository } from 'typeorm';
import { ExportSupportingAppendixProjectDto } from '../../contract.dto';

export interface ExportSupportingAppendixProjectResult {
  archive: archiver.Archiver;
  filename: string;
  metadata: {
    totalFiles: number;
    totalLecturers: number;
    size: number;
  };
}

@Injectable()
export class ExportSupportingAppendixProjectService {
  private readonly logger = new Logger(ExportSupportingAppendixProjectService.name);
  private readonly bucketName: string;

  constructor(
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
    private readonly minioService: MinioService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {
    this.bucketName = this.configService.get('MINIO_BUCKET_NAME');
  }

  /**
   * Export Supporting Appendix - Xuất phụ lục minh chứng đồ án
   * 1. Lấy danh sách giảng viên mời có profileFile với filter theo Projects
   * 2. Download từng file từ MinIO và zip lại
   * 3. Trả về stream để download
   */
  async exportSupportingAppendix(
    queryDto: ExportSupportingAppendixProjectDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<ExportSupportingAppendixProjectResult> {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục minh chứng đồ án ở khoa này');
    }

    const service = new VisitingLecturerQueryService(this.dataSource);
    const { data: lecturers } = await service.queryWithProjects(
      {
        ...queryDto,
        facultyDepartmentId: queryDto.facultyDepartmentId
          ? queryDto.facultyDepartmentId
          : !isAdmin
            ? permission.scope
            : undefined,
        isProjectPublished: true,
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
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (filesToExport.length === 0) {
      throw new NotFoundException('Không có file minh chứng .docx hợp lệ để xuất');
    }

    this.logger.log(`📦 Bắt đầu export ${filesToExport.length} file minh chứng từ ${lecturers.length} giảng viên mời`);

    const { academicYearId, projectBatchId, educationalSystemId } = queryDto || {};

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
      .select(['educationalSystem.educationLevels', 'educationalSystem.tuitions'])
      .where('educationalSystem.id = :educationalSystemId', {
        educationalSystemId,
      })
      .getOne();

    const educationalSystem = educationalSystemEntity
      ? `${educationalSystemEntity.educationLevels} ${educationalSystemEntity.tuitions}`
      : 'Tất cả hệ đào tạo';

    let projectBatchName = 'Tất cả các đợt';
    if (projectBatchId) {
      const batchEntity = await this.projectBatchRepository.findOne({ where: { id: projectBatchId } });
      if (batchEntity) {
        projectBatchName = batchEntity.name;
      }
    }

    const parts = [academicYear, projectBatchName, educationalSystem];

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
          // Download file từ MinIO thông qua MinioService
          const buffer = await this.minioService.getFile(file.objectKey, this.bucketName);
          if (!buffer) {
            this.logger.warn(`⚠️ Không thể download file ${file.objectKey}: buffer null`);
            continue;
          }

          const objectStream = Readable.from(buffer);

          // Tạo tên file trong zip (chỉ dùng originalName, không có folder)
          // Làm sạch tên file để tránh ký tự không hợp lệ
          const ext = path.extname(file.originalName);
          let finalZipEntryName = `${file.lecturerCode}_${file.lecturerName}${ext}`;

          // Nếu tên file với mã giảng viên vẫn trùng (trường hợp hiếm), thêm số thứ tự
          let counter = 1;
          while (usedFileNames.has(finalZipEntryName)) {
            finalZipEntryName = `${file.lecturerCode}_${file.lecturerName}_${counter}${ext}`;
            counter++;
          }

          // Đánh dấu tên file đã sử dụng
          usedFileNames.add(finalZipEntryName);

          // Append file vào zip (trực tiếp trong root, không có folder)
          archive.append(objectStream, { name: finalZipEntryName });

          this.logger.log(`✅ Đã thêm file vào zip: ${finalZipEntryName}`);
        } catch (error: any) {
          this.logger.warn(`⚠️ Không thể download file ${file.objectKey}: ${error.message}`);
        }
      }
    } catch (error: any) {
      throw new BadRequestException(`Không thể tạo zip: ${error.message}`);
    }

    return archive;
  }
}
