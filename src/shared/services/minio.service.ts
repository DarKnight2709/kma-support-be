import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as https from 'https';
import { Client } from 'minio';
import { firstValueFrom } from 'rxjs';
import Stream from 'stream';
import { InjectMinio } from '../decorators/minio.decorator';
import { ConfigService } from './config.service';

@Injectable()
export class MinioService {
  private readonly logger = new Logger(MinioService.name);
  private readonly unsafeAgent = new https.Agent({
    rejectUnauthorized: false,
  });

  constructor(
    @InjectMinio()
    private readonly minioClient: Client,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.initializeBucket().then();
  }

  async createBucket(bucketName: string, isPublic: boolean): Promise<void> {
    try {
      const bucketExists = await this.minioClient.bucketExists(bucketName);
      if (!bucketExists) {
        await this.minioClient.makeBucket(bucketName, 'us-east-1');
        this.logger.log(`✅ Bucket "${bucketName}" đã được tạo thành công`);
      }

      if (isPublic) {
        await this.setBucketPublic(bucketName);
        this.logger.log(`🌐 Bucket "${bucketName}" đã được set PUBLIC`);
      }
    } catch (error) {
      this.logger.error('Lỗi tạo bucket minio', error);
      throw new Error('Lỗi tạo bucket MinIO');
    }
  }

  async setBucketPublic(bucketName: string): Promise<void> {
    try {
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
    } catch (error) {
      this.logger.error('Lỗi set public bucket minio', error);
      throw new Error('Lỗi set public bucket MinIO');
    }
  }

  async upload(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
    originalName: string,
    bucketName: string,
  ): Promise<string> {
    try {
      await this.minioClient.putObject(bucketName, fileName, buffer, buffer.length, {
        'Content-Type': mimeType,
        'original-name': originalName,
      });

      return fileName;
    } catch (error) {
      this.logger.error('Lỗi khi upload file lên MinIO:', error);
      throw new Error('Không thể upload file lên MinIO');
    }
  }

  async getFile(fileName: string, bucketName: string): Promise<Buffer | null> {
    try {
      const stream = await this.minioClient.getObject(bucketName, fileName);

      return await this.streamToBuffer(stream);
    } catch (error) {
      this.logger.error(`Lỗi khi tải contract form từ MinIO: ${fileName}`, error);
      return null;
    }
  }

  async replaceByFileUrl(fileName: string, fileUrl: string, bucketName: string): Promise<void> {
    try {
      this.logger.log(`Bắt đầu tải file từ: ${fileUrl}`);

      // 1. Tải file từ URL của OnlyOffice dưới dạng stream
      const response = await firstValueFrom(
        this.httpService.get(fileUrl, {
          responseType: 'stream',
          httpsAgent: this.unsafeAgent,
        }),
      );

      // 2. Upload stream đó lên MinIO
      // putObject sẽ tự động GHI ĐÈ nếu fileName đã tồn tại.
      this.logger.log(`Bắt đầu upload (thay thế) file lên MinIO: ${bucketName}/${fileName}`);

      const contentType = response.headers['content-type'] || 'application/octet-stream';
      const contentLength = response.headers['content-length']
        ? parseInt(response.headers['content-length'], 10)
        : undefined;

      // Đặt MetaData để trình duyệt không cache file
      const metaData = {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      };

      await this.minioClient.putObject(bucketName, fileName, response.data, contentLength, metaData);

      this.logger.log(`Thay thế file thành công: ${fileName}`);
    } catch (error: any) {
      this.logger.error(`Lỗi khi thay thế file trên MinIO: ${fileName}`, error.stack);
      throw new Error('Không thể thay thế file trên MinIO');
    }
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  async cleanPreviewContracts() {
    const bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp';
    const stream = this.minioClient.listObjectsV2(bucketName, '', true);

    const files: any[] = [];

    for await (const obj of stream) {
      files.push(obj);
    }

    const now = Date.now();

    for (const file of files) {
      const createdAt = new Date(file.lastModified).getTime();

      // xoá sau 30 phút
      if (now - createdAt > 30 * 60 * 1000) {
        await this.minioClient.removeObject(bucketName, file.name);
        Logger.log('Đã xoá hợp đồng tạm: ' + file.name);
      }
    }
  }

  private async initializeBucket(): Promise<void> {
    try {
      await Promise.all([
        this.createBucket(this.configService.get('MINIO_BUCKET_NAME'), true),
        this.createBucket(this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME'), true),
        this.createBucket(this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME') + '-temp', true),
        this.createBucket(this.configService.get('MINIO_SCIENTIFIC_RESEARCH_BUCKET_NAME'), true),
        this.createBucket(this.configService.get('BACKUP_BUCKET_NAME'), true),
      ]);
    } catch (error) {
      this.logger.error('❌ Lỗi khi khởi tạo bucket:', error);
      throw new Error('Không thể khởi tạo bucket MinIO');
    }
  }

  /**
   * Hàm helper để chuyển đổi Stream thành Buffer
   */
  private streamToBuffer(stream: Stream): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }
}
