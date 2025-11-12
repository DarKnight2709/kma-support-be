import { NestFactory } from '@nestjs/core';
import * as Minio from 'minio';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { UserEntity } from '../database/entities/user.entity';
import { VisitingLecturerEntity } from '../database/entities/visiting-lecturer.entity';
import { ConfigService } from '../shared/services/config.service';

/**
 * Script để xóa các file không còn được liên kết với user/giảng viên mời
 *
 * Cách chạy: npm run clean-orphaned-files
 */
async function cleanOrphanedFiles() {
  console.log('🚀 Bắt đầu quét và xóa các file không còn được liên kết...\n');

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
    // 1. Thu thập tất cả file paths được reference trong database
    console.log(
      '📋 Đang thu thập danh sách file được liên kết trong database...',
    );
    const referencedFiles = new Set<string>();

    // Lấy file paths từ users
    const userRepository = dataSource.getRepository(UserEntity);
    const users = await userRepository.find();

    for (const user of users) {
      if (user.citizenIdFront?.fileName) {
        referencedFiles.add(user.citizenIdFront.fileName);
      }
      if (user.citizenIdBack?.fileName) {
        referencedFiles.add(user.citizenIdBack.fileName);
      }
      if (user.profileFile?.fileName) {
        referencedFiles.add(user.profileFile.fileName);
      }
      if (user.highestDegree?.fileName) {
        referencedFiles.add(user.highestDegree.fileName);
      }
      if (user.qrCode?.fileName) {
        referencedFiles.add(user.qrCode.fileName);
      }
    }
    console.log(`✅ Tìm thấy ${users.length} users`);

    // Lấy file paths từ visiting lecturers
    const visitingLecturerRepository = dataSource.getRepository(
      VisitingLecturerEntity,
    );
    const visitingLecturers = await visitingLecturerRepository.find();

    for (const lecturer of visitingLecturers) {
      if (lecturer.citizenIdFront?.fileName) {
        referencedFiles.add(lecturer.citizenIdFront.fileName);
      }
      if (lecturer.citizenIdBack?.fileName) {
        referencedFiles.add(lecturer.citizenIdBack.fileName);
      }
      if (lecturer.profileFile?.fileName) {
        referencedFiles.add(lecturer.profileFile.fileName);
      }
      if (lecturer.highestDegree?.fileName) {
        referencedFiles.add(lecturer.highestDegree.fileName);
      }
      if (lecturer.qrCode?.fileName) {
        referencedFiles.add(lecturer.qrCode.fileName);
      }
    }
    console.log(`✅ Tìm thấy ${visitingLecturers.length} giảng viên mời`);
    console.log(`📊 Tổng số file được liên kết: ${referencedFiles.size}\n`);

    // 2. Lấy tất cả file trên MinIO
    console.log('📋 Đang quét tất cả file trên MinIO...');
    const allMinioFiles: string[] = [];
    const stream = minioClient.listObjectsV2(bucketName, '', true);

    for await (const obj of stream) {
      if (obj.name) {
        allMinioFiles.push(obj.name);
      }
    }
    console.log(`✅ Tìm thấy ${allMinioFiles.length} file trên MinIO\n`);

    // 3. Tìm các file không được reference (orphaned files)
    console.log('🔍 Đang tìm các file không còn được liên kết...');
    const orphanedFiles: string[] = [];

    for (const minioFile of allMinioFiles) {
      if (!referencedFiles.has(minioFile)) {
        orphanedFiles.push(minioFile);
      }
    }

    console.log(
      `📊 Tìm thấy ${orphanedFiles.length} file không được liên kết\n`,
    );

    if (orphanedFiles.length === 0) {
      console.log('✅ Không có file nào cần xóa. Hệ thống sạch sẽ!\n');
      return;
    }

    // 4. Hiển thị danh sách file sẽ bị xóa
    console.log('📝 Danh sách file sẽ bị xóa:');
    console.log('='.repeat(80));

    // Nhóm file theo thư mục
    const filesByFolder = new Map<string, string[]>();
    for (const file of orphanedFiles) {
      const folder = file.substring(0, file.lastIndexOf('/')) || '(root)';
      if (!filesByFolder.has(folder)) {
        filesByFolder.set(folder, []);
      }
      filesByFolder.get(folder)!.push(file);
    }

    for (const [folder, files] of filesByFolder.entries()) {
      console.log(`\n📁 ${folder} (${files.length} file)`);
      for (const file of files) {
        const fileName = file.substring(file.lastIndexOf('/') + 1);
        console.log(`   - ${fileName}`);
      }
    }
    console.log('\n' + '='.repeat(80));

    // 5. Xóa các file
    console.log('\n⚠️  Bắt đầu xóa các file...\n');

    let deletedCount = 0;
    let errorCount = 0;

    for (const file of orphanedFiles) {
      try {
        await minioClient.removeObject(bucketName, file);
        console.log(`✅ Đã xóa: ${file}`);
        deletedCount++;
      } catch (error: any) {
        console.error(`❌ Lỗi khi xóa: ${file}`);
        console.error(`   Lỗi: ${error.message}`);
        errorCount++;
      }
    }

    // 6. Tổng kết
    console.log('\n' + '='.repeat(80));
    console.log('📊 TỔNG KẾT:');
    console.log('='.repeat(80));
    console.log(`📂 Tổng số file trên MinIO: ${allMinioFiles.length}`);
    console.log(`🔗 Số file được liên kết: ${referencedFiles.size}`);
    console.log(`🗑️  Số file không được liên kết: ${orphanedFiles.length}`);
    console.log(`✅ Số file đã xóa thành công: ${deletedCount}`);
    console.log(`❌ Số file lỗi: ${errorCount}`);
    console.log('='.repeat(80));
    console.log('\n✅ Hoàn thành!\n');
  } catch (error: any) {
    console.error('\n❌ Lỗi khi thực thi script:', error);
    throw error;
  } finally {
    await app.close();
  }
}

// Chạy script
cleanOrphanedFiles()
  .then(() => {
    console.log('🎉 Script hoàn thành thành công!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Script thất bại:', error);
    process.exit(1);
  });
