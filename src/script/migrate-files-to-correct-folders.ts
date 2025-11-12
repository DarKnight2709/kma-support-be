import { NestFactory } from '@nestjs/core';
import * as Minio from 'minio';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { UserEntity } from '../database/entities/user.entity';
import { VisitingLecturerEntity } from '../database/entities/visiting-lecturer.entity';
import { FileUploadResponseDto } from '../modules/files/files.dto';
import { ConfigService } from '../shared/services/config.service';

interface FileField {
  fieldName: string;
  file: FileUploadResponseDto;
}

interface EntityWithFiles {
  id: string;
  type: 'user' | 'visiting-lecturer';
  code: string;
  fullName: string;
  facultyDepartmentName: string;
  files: FileField[];
}

/**
 * Script để di chuyển các file về đúng thư mục của user/giảng viên mời
 *
 * Cách chạy: npm run ts-node src/script/migrate-files-to-correct-folders.ts
 */
async function migrateFilesToCorrectFolders() {
  console.log('🚀 Bắt đầu quét và di chuyển file về đúng thư mục...\n');

  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);
  const configService = app.get(ConfigService);

  // Khởi tạo MinIO client
  const bucketName = configService.get('MINIO_BUCKET_NAME');
  const minioClient = new Minio.Client({
    endPoint: configService.get('MINIO_HOST'),
    port: configService.get('MINIO_PORT'),
    useSSL: false,
    accessKey: configService.get('MINIO_ACCESSKEY'),
    secretKey: configService.get('MINIO_SECRETKEY'),
  });

  try {
    // 1. Lấy danh sách tất cả users
    console.log('📋 Đang tải danh sách users...');
    const userRepository = dataSource.getRepository(UserEntity);
    const users = await userRepository.find({
      relations: ['facultyDepartment'],
    });
    console.log(`✅ Tìm thấy ${users.length} users\n`);

    // 2. Lấy danh sách tất cả giảng viên mời
    console.log('📋 Đang tải danh sách giảng viên mời...');
    const visitingLecturerRepository = dataSource.getRepository(
      VisitingLecturerEntity,
    );
    const visitingLecturers = await visitingLecturerRepository.find({
      relations: ['facultyDepartment'],
    });
    console.log(`✅ Tìm thấy ${visitingLecturers.length} giảng viên mời\n`);

    // 3. Chuẩn bị danh sách entities cần xử lý
    const entitiesToProcess: EntityWithFiles[] = [];

    // Xử lý users
    for (const user of users) {
      const files: FileField[] = [];

      if (user.citizenIdFront) {
        files.push({ fieldName: 'citizenIdFront', file: user.citizenIdFront });
      }
      if (user.citizenIdBack) {
        files.push({ fieldName: 'citizenIdBack', file: user.citizenIdBack });
      }
      if (user.profileFile) {
        files.push({ fieldName: 'profileFile', file: user.profileFile });
      }
      if (user.highestDegree) {
        files.push({ fieldName: 'highestDegree', file: user.highestDegree });
      }
      if (user.qrCode) {
        files.push({ fieldName: 'qrCode', file: user.qrCode });
      }

      if (files.length > 0) {
        entitiesToProcess.push({
          id: user.id,
          type: 'user',
          code: user.code,
          fullName: user.fullName,
          facultyDepartmentName: user.facultyDepartment.name,
          files,
        });
      }
    }

    // Xử lý visiting lecturers
    for (const lecturer of visitingLecturers) {
      const files: FileField[] = [];

      if (lecturer.citizenIdFront) {
        files.push({
          fieldName: 'citizenIdFront',
          file: lecturer.citizenIdFront,
        });
      }
      if (lecturer.citizenIdBack) {
        files.push({
          fieldName: 'citizenIdBack',
          file: lecturer.citizenIdBack,
        });
      }
      if (lecturer.profileFile) {
        files.push({ fieldName: 'profileFile', file: lecturer.profileFile });
      }
      if (lecturer.highestDegree) {
        files.push({
          fieldName: 'highestDegree',
          file: lecturer.highestDegree,
        });
      }
      if (lecturer.qrCode) {
        files.push({ fieldName: 'qrCode', file: lecturer.qrCode });
      }

      if (files.length > 0) {
        entitiesToProcess.push({
          id: lecturer.id,
          type: 'visiting-lecturer',
          code: lecturer.code,
          fullName: lecturer.fullName,
          facultyDepartmentName: lecturer.facultyDepartment.name,
          files,
        });
      }
    }

    console.log(`📊 Tổng số entity cần xử lý: ${entitiesToProcess.length}\n`);

    // 4. Xử lý từng entity
    let totalFilesProcessed = 0;
    let totalFilesMoved = 0;
    let totalFilesSkipped = 0;
    let totalFilesError = 0;

    for (const entity of entitiesToProcess) {
      const correctFolderPath = `${entity.facultyDepartmentName}/${entity.code} - ${entity.fullName}`;

      console.log(
        `\n🔍 Đang xử lý ${entity.type}: ${entity.code} - ${entity.fullName}`,
      );
      console.log(`   Thư mục đúng: ${correctFolderPath}`);

      for (const fileField of entity.files) {
        totalFilesProcessed++;
        const file = fileField.file;
        const currentFilePath = file.fileName;

        // Kiểm tra xem file có đang ở đúng folder không
        const currentFolder = currentFilePath.substring(
          0,
          currentFilePath.lastIndexOf('/'),
        );

        if (currentFolder === correctFolderPath) {
          console.log(
            `   ✓ ${fileField.fieldName}: Đã ở đúng thư mục (${currentFilePath})`,
          );
          totalFilesSkipped++;
          continue;
        }

        // File ở sai folder, cần di chuyển
        const fileName = currentFilePath.substring(
          currentFilePath.lastIndexOf('/') + 1,
        );
        const newFilePath = `${correctFolderPath}/${fileName}`;

        try {
          // Kiểm tra xem file nguồn có tồn tại không
          await minioClient.statObject(bucketName, currentFilePath);

          // Copy file sang vị trí mới
          await minioClient.copyObject(
            bucketName,
            newFilePath,
            `/${bucketName}/${currentFilePath}`,
          );

          // Xóa file cũ
          await minioClient.removeObject(bucketName, currentFilePath);

          console.log(`   ✅ ${fileField.fieldName}: Di chuyển thành công`);
          console.log(`      Từ: ${currentFilePath}`);
          console.log(`      Đến: ${newFilePath}`);

          // Cập nhật database
          file.fileName = newFilePath;
          file.url = newFilePath;

          if (entity.type === 'user') {
            await userRepository.update(entity.id, {
              [fileField.fieldName]: file,
            });
          } else {
            await visitingLecturerRepository.update(entity.id, {
              [fileField.fieldName]: file,
            });
          }

          totalFilesMoved++;
        } catch (error: any) {
          console.error(`   ❌ ${fileField.fieldName}: Lỗi khi di chuyển file`);
          console.error(`      File: ${currentFilePath}`);
          console.error(`      Lỗi: ${error.message}`);
          totalFilesError++;
        }
      }
    }

    // 5. Tổng kết
    console.log('\n' + '='.repeat(60));
    console.log('📊 TỔNG KẾT:');
    console.log('='.repeat(60));
    console.log(`✅ Tổng số file đã xử lý: ${totalFilesProcessed}`);
    console.log(`📦 Số file đã di chuyển: ${totalFilesMoved}`);
    console.log(`⏭️  Số file bỏ qua (đã đúng thư mục): ${totalFilesSkipped}`);
    console.log(`❌ Số file lỗi: ${totalFilesError}`);
    console.log('='.repeat(60));
    console.log('\n✅ Hoàn thành!\n');
  } catch (error: any) {
    console.error('\n❌ Lỗi khi thực thi script:', error);
    throw error;
  } finally {
    await app.close();
  }
}

// Chạy script
migrateFilesToCorrectFolders()
  .then(() => {
    console.log('🎉 Script hoàn thành thành công!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Script thất bại:', error);
    process.exit(1);
  });
