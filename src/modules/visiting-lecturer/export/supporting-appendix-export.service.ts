import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import { createReadStream, createWriteStream, mkdirSync } from 'fs';
import * as fs from 'fs/promises';
import { Client } from 'minio';
import * as path from 'path';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { Repository } from 'typeorm';
import { QuerySupportingAppendixExportDto } from '../visiting-lecturer.dto';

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
   * Khởi tạo thư mục tạm cho export (tạo nếu chưa tồn tại, có rồi thì bỏ qua)
   * Gọi trong constructor để setup ban đầu và có thể gọi lại khi cần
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
   * Export Supporting Appendix - Xuất phụ lục minh chứng giảng viên mời
   * 1. Lấy danh sách giảng viên có profileFile với filter theo Standards
   * 2. Download từng file từ MinIO và zip lại
   * 3. Trả về stream để download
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

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const exportFolder = path.join(
      this.tempRoot,
      `phu-luc-minh-chung-giang-vien-moi-${timestamp}`,
    );

    try {
      await fs.mkdir(exportFolder, { recursive: true });
      this.logger.log(`✅ Đã tạo thư mục export: ${exportFolder}`);
    } catch (error: any) {
      this.logger.error(
        `❌ Lỗi khi tạo thư mục export: ${error.message}`,
        error.stack,
      );
      throw new Error(`Không thể tạo thư mục export: ${error.message}`);
    }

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

    const zipFilePath = path.join(exportFolder, zipFileName);
    try {
      // 4. Tạo zip file từ các file trên MinIO
      await this.createZipFromMinioFiles(filesToExport, zipFilePath);

      // 5. Lấy thông tin file
      const stats = await fs.stat(zipFilePath);

      // 6. Tạo stream để download
      const stream = createReadStream(zipFilePath);

      // 7. Cleanup sau khi stream được đọc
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
          totalLecturers: new Set(filesToExport.map((f) => f.lecturerCode))
            .size,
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

              this.logger.log(`✅ Đã thêm file vào zip: ${finalZipEntryName}`);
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
    return value
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
