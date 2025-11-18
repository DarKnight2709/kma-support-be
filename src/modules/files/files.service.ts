import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Client } from 'minio';
import * as sharp from 'sharp';
import { UserEntity } from 'src/database/entities/user.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { UserService } from '../user/user.service';
import {
  FileUploadResponseDto,
  MultipleFileUploadResponseDto,
} from './files.dto';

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
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ];
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @InjectMinio() private readonly minioClient: Client,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => UserService))
    private readonly userService: UserService,
  ) {
    this.bucketName = this.configService.get('MINIO_BUCKET_NAME');
    this.initializeBucket();
  }

  private async initializeBucket(): Promise<void> {
    try {
      const bucketExists = await this.minioClient.bucketExists(this.bucketName);
      if (!bucketExists) {
        await this.minioClient.makeBucket(this.bucketName, 'us-east-1');
        this.logger.log(
          `✅ Bucket "${this.bucketName}" đã được tạo thành công`,
        );

        // Set bucket public
        await this.setBucketPublic(this.bucketName);
        this.logger.log(`🌐 Bucket "${this.bucketName}" đã được set PUBLIC`);
      }
    } catch (error) {
      this.logger.error('❌ Lỗi khi khởi tạo bucket:', error);
      throw new Error('Không thể khởi tạo bucket MinIO');
    }
  }

  private async setBucketPublic(bucketName: string): Promise<void> {
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${bucketName}/*`],
        },
      ],
    };

    await this.minioClient.setBucketPolicy(bucketName, JSON.stringify(policy));
  }

  private generateFileName(originalName: string, folderPath: string): string {
    const timestamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[-:]/g, '')
      .replace('T', '-');
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const extension = originalName.split('.').pop();
    const filename = `${this.sanitizeFilename(originalName.split('.').shift() || '')}-${timestamp}-${randomSuffix}.${extension}`;
    return `${folderPath}/${filename}`;
  }

  private sanitizeFilename(name: string): string {
    try {
      return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // bỏ dấu tiếng Việt
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^a-zA-Z0-9]+/g, '-') // giữ nguyên chữ hoa chữ thường
        .replace(/^-+|-+$/g, '') // bỏ dấu - ở đầu/cuối
        .trim();
    } catch (error) {
      console.error('Error sanitizing filename:', error);
      return '';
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
    try {
      const user = await this.userService.findOne(userId);
      if (!user) {
        throw new BadRequestException('Không tìm thấy thông tin người dùng');
      }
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
  ): Promise<string> {
    try {
      await this.minioClient.putObject(
        this.bucketName,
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

  async uploadFile(
    file: Express.Multer.File,
    userId: string,
  ): Promise<FileUploadResponseDto> {
    this.validateFile(file);

    const originalName = file.originalname;
    const folderPath = await this.createFolderPath(userId);
    const fileName = this.generateFileName(originalName, folderPath);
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
    const url = await this.uploadToMinio(
      fileBuffer,
      fileName,
      mimeType,
      this.sanitizeFilename(originalName),
    );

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
  ): Promise<MultipleFileUploadResponseDto> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Không có file nào được upload');
    }

    const uploadPromises = files.map((file) => this.uploadFile(file, userId));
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
  async renameFolderOnMinio(
    oldFolderPath: string,
    newFolderPath: string,
  ): Promise<void> {
    try {
      this.logger.log(
        `🔄 Bắt đầu đổi tên folder: ${oldFolderPath} -> ${newFolderPath}`,
      );

      // Lấy danh sách tất cả objects trong folder cũ
      const objectsList: string[] = [];
      const stream = this.minioClient.listObjectsV2(
        this.bucketName,
        oldFolderPath,
        true,
      );

      for await (const obj of stream) {
        if (obj.name) {
          objectsList.push(obj.name);
        }
      }

      if (objectsList.length === 0) {
        this.logger.log(
          `ℹ️ Không có file nào trong folder ${oldFolderPath}, bỏ qua việc đổi tên`,
        );
        return;
      }

      this.logger.log(
        `📦 Tìm thấy ${objectsList.length} file(s) cần di chuyển`,
      );

      // Copy từng file sang folder mới và xóa file cũ
      for (const oldObjectName of objectsList) {
        const fileName = oldObjectName.replace(oldFolderPath + '/', '');
        const newObjectName = `${newFolderPath}/${fileName}`;

        // Copy object sang vị trí mới
        await this.minioClient.copyObject(
          this.bucketName,
          newObjectName,
          `/${this.bucketName}/${oldObjectName}`,
        );

        // Xóa object cũ
        await this.minioClient.removeObject(this.bucketName, oldObjectName);

        this.logger.log(`✅ Di chuyển: ${oldObjectName} -> ${newObjectName}`);
      }

      this.logger.log(
        `✅ Hoàn thành đổi tên folder: ${oldFolderPath} -> ${newFolderPath}`,
      );
    } catch (error) {
      this.logger.error('❌ Lỗi khi đổi tên folder trên MinIO:', error);
      throw new Error('Không thể đổi tên folder trên MinIO');
    }
  }

  /**
   * Xử lý đổi tên folder khi user thay đổi code hoặc fullName
   * @param userId ID của user
   * @param oldCode Mã nhân viên cũ
   * @param oldFullName Tên nhân viên cũ
   */
  async handleUserInfoChange(
    user: UserEntity,
    oldCode: string,
    oldFullName: string,
  ): Promise<void> {
    try {
      const facultyDepartmentName = user.facultyDepartment.name;
      const oldFolderPath = `${facultyDepartmentName}/${oldCode} - ${oldFullName}`;
      console.log(
        '🚀 ~ FilesService ~ handleUserInfoChange ~ oldFolderPath:',
        oldFolderPath,
      );
      const newFolderPath = `${facultyDepartmentName}/${user.code} - ${user.fullName}`;
      console.log(
        '🚀 ~ FilesService ~ handleUserInfoChange ~ newFolderPath:',
        newFolderPath,
      );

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
}
