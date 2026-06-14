import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Client } from 'minio';
import * as sharp from 'sharp';
import { UserEntity } from 'src/database/entities/user.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { generateFileName, sanitizeFilename } from 'src/shared/utils/utils';
import { FileUploadResponseDto, INSERT_TO, MultipleFileUploadResponseDto } from './files.dto';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';

@Injectable()
export class FilesService {
  private readonly bucketName: string;
  private readonly allowedImageMimes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/bmp',
    'image/tiff',
  ];
  private readonly allowedDocumentMimes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel-ke-khai-vuot-gio',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ];
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @InjectMinio() private readonly minioClient: Client,
    private readonly configService: ConfigService,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_BUCKET_NAME');
  }

  async uploadFile(file: Express.Multer.File, userId: string, insertTo?: INSERT_TO): Promise<FileUploadResponseDto> {
    const folderPath = await this.createFolderPath(userId);
    return this.uploadFileToFolder(file, folderPath, insertTo);
  }

  async uploadPublicSupplementFiles(files: Express.Multer.File[]): Promise<MultipleFileUploadResponseDto> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Không có file nào được upload');
    }

    const folderPath = 'public/visiting-lecturer-supplements';
    const uploadedFiles = await Promise.all(files.map((file) => this.uploadFileToFolder(file, folderPath)));
    const totalSize = uploadedFiles.reduce((sum, file) => sum + file.size, 0);

    return {
      files: uploadedFiles,
      totalFiles: uploadedFiles.length,
      totalSize,
    };
  }

  private async uploadFileToFolder(
    file: Express.Multer.File,
    folderPath: string,
    insertTo?: INSERT_TO,
  ): Promise<FileUploadResponseDto> {
    this.validateFile(file);

    const originalName = file.originalname;
    const fileName = generateFileName(originalName, folderPath);
    const mimeType = file.mimetype;
    let fileBuffer = file.buffer;
    let fileType: 'image' | 'document';

    // Xử lý file ảnh
    if (this.isImageFile(mimeType)) {
      fileType = 'image';
      fileBuffer = await this.optimizeImage(fileBuffer);
    } else {
      fileType = 'document';
    }

    // Upload lên MinIO
    const url = await this.uploadToMinio(fileBuffer, fileName, mimeType, sanitizeFilename(originalName), insertTo);

    return {
      originalName,
      fileName,
      url,
      size: fileBuffer.length,
      mimeType,
      fileType,
      uploadedAt: new Date(),
    };
  }

  async uploadMultipleFiles(
    files: Express.Multer.File[],
    userId: string,
    insertTo?: INSERT_TO,
  ): Promise<MultipleFileUploadResponseDto> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Không có file nào được upload');
    }

    const uploadPromises = files.map((file) => this.uploadFile(file, userId, insertTo));
    const uploadedFiles = await Promise.all(uploadPromises);

    const totalSize = uploadedFiles.reduce((sum, file) => sum + file.size, 0);

    return {
      files: uploadedFiles,
      totalFiles: uploadedFiles.length,
      totalSize,
    };
  }

  /**
   * Đổi tên folder của user trên MinIO
   * @param oldFolderPath Đường dẫn folder cũ
   * @param newFolderPath Đường dẫn folder mới
   */
  async renameFolderOnMinio(oldFolderPath: string, newFolderPath: string): Promise<void> {
    try {
      this.logger.log(`🔄 Bắt đầu đổi tên folder: ${oldFolderPath} -> ${newFolderPath}`);

      // Lấy danh sách tất cả objects trong folder cũ
      const objectsList: string[] = [];
      const stream = this.minioClient.listObjectsV2(this.bucketName, oldFolderPath, true);

      for await (const obj of stream) {
        if (obj.name) {
          objectsList.push(obj.name);
        }
      }

      if (objectsList.length === 0) {
        this.logger.log(`ℹ️ Không có file nào trong folder ${oldFolderPath}, bỏ qua việc đổi tên`);
        return;
      }

      this.logger.log(`📦 Tìm thấy ${objectsList.length} file(s) cần di chuyển`);

      // Copy từng file sang folder mới và xóa file cũ
      for (const oldObjectName of objectsList) {
        const fileName = oldObjectName.replace(oldFolderPath + '/', '');
        const newObjectName = `${newFolderPath}/${fileName}`;

        // Copy object sang vị trí mới
        await this.minioClient.copyObject(this.bucketName, newObjectName, `/${this.bucketName}/${oldObjectName}`);

        // Xóa object cũ
        await this.minioClient.removeObject(this.bucketName, oldObjectName);

        this.logger.log(`✅ Di chuyển: ${oldObjectName} -> ${newObjectName}`);
      }

      this.logger.log(`✅ Hoàn thành đổi tên folder: ${oldFolderPath} -> ${newFolderPath}`);
    } catch (error) {
      this.logger.error('❌ Lỗi khi đổi tên folder trên MinIO:', error);
      throw new Error('Không thể đổi tên folder trên MinIO');
    }
  }

  /**
   * Xử lý đổi tên folder khi user thay đổi code hoặc fullName
   * @param user
   * @param oldCode Mã nhân viên cũ
   * @param oldFullName Tên nhân viên cũ
   */
  async handleUserInfoChange(user: UserEntity, oldCode: string, oldFullName: string): Promise<void> {
    try {
      const facultyDepartmentName = user.facultyDepartment.name;
      const oldFolderPath = `${facultyDepartmentName}/${oldCode} - ${oldFullName}`;
      console.log('🚀 ~ FilesService ~ handleUserInfoChange ~ oldFolderPath:', oldFolderPath);
      const newFolderPath = `${facultyDepartmentName}/${user.code} - ${user.fullName}`;
      console.log('🚀 ~ FilesService ~ handleUserInfoChange ~ newFolderPath:', newFolderPath);

      // Chỉ rename nếu folder path thực sự thay đổi
      if (oldFolderPath !== newFolderPath) {
        await this.renameFolderOnMinio(oldFolderPath, newFolderPath);
      }
    } catch (error) {
      this.logger.error('❌ Lỗi khi xử lý thay đổi thông tin user:', error);
      // Không throw error để không ảnh hưởng đến việc update user
      // Chỉ log lỗi
    }
  }

  private isImageFile(mimeType: string): boolean {
    return this.allowedImageMimes.includes(mimeType.toLowerCase());
  }

  private isDocumentFile(mimeType: string): boolean {
    return this.allowedDocumentMimes.includes(mimeType.toLowerCase());
  }

  private validateFile(file: Express.Multer.File): void {
    const mimeType = file.mimetype.toLowerCase();

    if (!this.isImageFile(mimeType) && !this.isDocumentFile(mimeType)) {
      throw new BadRequestException(
        `Định dạng file không được hỗ trợ. Chỉ chấp nhận: ${[
          ...this.allowedImageMimes,
          ...this.allowedDocumentMimes,
        ].join(', ')}`,
      );
    }

    // Giới hạn kích thước file (50MB)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      throw new BadRequestException('Kích thước file không được vượt quá 50MB');
    }
  }

  private async optimizeImage(buffer: Buffer): Promise<Buffer> {
    try {
      const image = sharp(buffer);
      const metadata = await image.metadata();

      // Nếu ảnh quá lớn, resize xuống
      const maxWidth = 1920;
      const maxHeight = 1080;

      if (metadata.width && metadata.height) {
        if (metadata.width > maxWidth || metadata.height > maxHeight) {
          image.resize(maxWidth, maxHeight, {
            fit: 'inside',
            withoutEnlargement: true,
          });
        }
      }

      // Tối ưu chất lượng
      return await image
        .jpeg({ quality: 85, progressive: true })
        .png({ quality: 85, progressive: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch (error) {
      this.logger.error('❌ Lỗi khi tối ưu ảnh:', error);
      // Nếu lỗi tối ưu, trả về buffer gốc
      return buffer;
    }
  }

  private async createFolderPath(userId: string): Promise<string> {
    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
      relations: {
        facultyDepartment: true,
      },
      select: {
        id: true,
        fullName: true,
        facultyDepartment: {
          id: true,
          name: true,
        },
      },
    });
    if (!user) {
      throw new BadRequestException('Không tìm thấy thông tin người dùng');
    }
    try {
      return `${user.facultyDepartment.name}/${user.code} - ${user.fullName}`;
    } catch (error) {
      this.logger.error('❌ Lỗi khi tạo đường dẫn folder:', error);
      throw new BadRequestException('Không thể tạo đường dẫn folder');
    }
  }

  private async uploadToMinio(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
    originalName: string,
    insertTo?: INSERT_TO,
  ): Promise<string> {
    let bucketName = this.bucketName;

    if (insertTo === INSERT_TO.SCIENTIFIC_RESEARCH) {
      bucketName = this.configService.get('MINIO_SCIENTIFIC_RESEARCH_BUCKET_NAME');
    }

    try {
      await this.minioClient.putObject(bucketName, fileName, buffer, buffer.length, {
        'Content-Type': mimeType,
        'original-name': originalName,
      });

      return fileName;
    } catch (error) {
      this.logger.error('❌ Lỗi khi upload file lên MinIO:', error);
      throw new Error('Không thể upload file lên MinIO');
    }
  }
}
