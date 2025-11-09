import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Client } from 'minio';
import * as archiver from 'archiver';
import { createWriteStream, createReadStream } from 'fs';
import * as fs from 'fs/promises';
import * as path from 'path';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { QuerySupportingAppendixExportDto } from '../visiting-lecturer.dto';
import { ILike, IsNull, Not, Repository } from 'typeorm';

export interface SupportingAppendixExportResult {
  stream: NodeJS.ReadableStream;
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
  private readonly tempRoot: string;

  constructor(
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectMinio() private readonly minioClient: Client,
    private readonly configService: ConfigService,
  ) {
    this.bucketName = this.configService.get('MINIO_BUCKET_NAME');
    this.tempRoot = path.join(process.cwd(), 'temp-export');
  }

  /**
   * Export Supporting Appendix - Xuất phụ lục minh chứng giảng viên mời
   * Logic tương tự backup service:
   * 1. Lấy danh sách giảng viên có profileFile với filter theo Standards
   * 2. Download từng file từ MinIO và zip lại (giống backupMinioFiles)
   * 3. Trả về stream để download (giống downloadBackup)
   */
  async exportSupportingAppendix(
    queryDto?: QuerySupportingAppendixExportDto,
  ): Promise<SupportingAppendixExportResult> {
    // 1. Lấy danh sách giảng viên có profileFile với filter theo logic getClassStatsByVisitingLecturer
    const lecturers = await this.getLecturersWithFilters(queryDto);

    if (lecturers.length === 0) {
      throw new NotFoundException(
        'Không có hồ sơ minh chứng nào của giảng viên mời để xuất',
      );
    }

    // 2. Chuẩn bị danh sách files để download (tương tự backup có minioObjectKey)
    const filesToExport = lecturers
      .map((lecturer) => {
        const file = lecturer.profileFile;
        if (!file || !file.fileName) {
          return null;
        }
        return {
          objectKey: file.fileName, // Đây là minioObjectKey (giống backup.minioObjectKey)
          originalName: file.originalName || `${lecturer.code}.pdf`,
          lecturerCode: lecturer.code,
          lecturerName: lecturer.fullName,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (filesToExport.length === 0) {
      throw new NotFoundException(
        'Không có file minh chứng hợp lệ để xuất',
      );
    }

    this.logger.log(
      `📦 Bắt đầu export ${filesToExport.length} file minh chứng từ ${lecturers.length} giảng viên mời`,
    );

    // 3. Tạo thư mục tạm để lưu zip file (giống backupFolderPath)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const exportFolder = path.join(
      this.tempRoot,
      `supporting-appendix-${timestamp}`,
    );
    await fs.mkdir(exportFolder, { recursive: true });

    const zipFileName = `Supporting-Appendix-Visiting-Lecturers-${new Date()
      .toISOString()
      .split('T')[0]}.zip`;
    const zipFilePath = path.join(exportFolder, zipFileName);

    try {
      // 4. Tạo zip file từ các file trên MinIO (logic giống backupMinioFiles)
      await this.createZipFromMinioFiles(filesToExport, zipFilePath);

      // 5. Lấy thông tin file (giống backup service)
      const stats = await fs.stat(zipFilePath);

      // 6. Tạo stream để download (giống downloadBackup)
      const stream = createReadStream(zipFilePath);

      // 7. Cleanup sau khi stream được đọc (giống backup)
      stream.on('end', () => {
        setTimeout(async () => {
          try {
            await fs.rm(exportFolder, { recursive: true, force: true });
            this.logger.log(`✅ Đã dọn dẹp thư mục tạm: ${exportFolder}`);
          } catch (error: any) {
            this.logger.warn(
              `⚠️ Không thể dọn dẹp thư mục tạm: ${error.message}`,
            );
          }
        }, 1000);
      });

      return {
        stream,
        filename: zipFileName,
        metadata: {
          totalFiles: filesToExport.length,
          totalLecturers: new Set(
            filesToExport.map((f) => f.lecturerCode),
          ).size,
          size: stats.size,
        },
      };
    } catch (error) {
      // Cleanup nếu có lỗi
      await fs.rm(exportFolder, { recursive: true, force: true }).catch(() => {
        this.logger.warn('Không thể dọn dẹp thư mục tạm khi xảy ra lỗi');
      });
      throw error;
    }
  }

  /**
   * Lấy danh sách giảng viên có profileFile với filter theo logic getClassStatsByVisitingLecturer
   * Logic: Query VisitingLecturerEntity với join với StandardEntity thông qua firstVisitingLecturerId hoặc secondVisitingLecturerId
   */
  private async getLecturersWithFilters(
    queryDto?: QuerySupportingAppendixExportDto,
  ): Promise<VisitingLecturerEntity[]> {
    const { search, facultyDepartmentId, academicYearId, semester } =
      queryDto || {};

    // Nếu không có filter về academicYearId hoặc semester, chỉ query đơn giản
    if (!academicYearId && !semester) {
      const whereConditions: any = {
        profileFile: Not(IsNull()),
        facultyDepartmentId: facultyDepartmentId || undefined,
      };

      if (search) {
        whereConditions.fullName = ILike(`%${search}%`);
      }

      return await this.visitingLecturerRepository.find({
        where: whereConditions,
        select: {
          id: true,
          code: true,
          fullName: true,
          profileFile: true,
        },
        order: { code: 'ASC' },
      });
    }

    // Nếu có filter về academicYearId hoặc semester, cần join với StandardEntity
    // Query builder để join với StandardEntity
    const queryBuilder = this.visitingLecturerRepository
      .createQueryBuilder('lecturer')
      .where('lecturer.profile_file IS NOT NULL')
      .select([
        'lecturer.id',
        'lecturer.code',
        'lecturer.full_name',
        'lecturer.profile_file',
      ])
      .orderBy('lecturer.code', 'ASC');

    // Filter theo facultyDepartmentId
    if (facultyDepartmentId) {
      queryBuilder.andWhere('lecturer.faculty_department_id = :facultyDepartmentId', {
        facultyDepartmentId,
      });
    }

    // Filter theo search (fullName)
    if (search) {
      queryBuilder.andWhere('lecturer.full_name ILIKE :search', {
        search: `%${search}%`,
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
    }>,
    zipFilePath: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const output = createWriteStream(zipFilePath);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => {
        this.logger.log(`✅ Đã tạo zip file: ${zipFilePath}`);
        resolve();
      });

      archive.on('error', (error) => {
        this.logger.error('❌ Lỗi khi tạo zip:', error);
        reject(error);
      });

      archive.pipe(output);

      // Download và append từng file vào zip
      const processFiles = async () => {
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

              this.logger.log(
                `✅ Đã thêm file vào zip: ${finalZipEntryName}`,
              );
            } catch (error: any) {
              this.logger.warn(
                `⚠️ Không thể download file ${file.objectKey}: ${error.message}`,
              );
              // Tiếp tục với file khác
            }
          }

          // Finalize archive
          archive.finalize();
        } catch (error: any) {
          reject(new Error(`Failed to create zip: ${error.message}`));
        }
      };

      processFiles();
    });
  }

  /**
   * Làm sạch tên file/folder để tránh lỗi trên Windows
   */
  private safeSegment(value: string): string {
    return value.replace(/[\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
  }
}
