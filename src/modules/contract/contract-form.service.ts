import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Client } from 'minio';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { Repository } from 'typeorm';
import { FileUploadResponseDto } from '../files/files.dto';

@Injectable()
export class ContractFormService {
  private readonly logger = new Logger(ContractFormService.name);
  private readonly bucketName: string;

  constructor(
    @InjectMinio()
    private readonly minioClient: Client,
    private readonly configService: ConfigService,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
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
      }
    } catch (error) {
      this.logger.error('❌ Lỗi khi khởi tạo bucket:', error);
      throw new Error('Không thể khởi tạo bucket MinIO');
    }
  }

  async getAllContractForm() {
    try {
      const contractForms = await this.educationalSystemRepository.find({
        select: {
          id: true,
          educationLevels: true,
          tuitions: true,
          contractForm: true,
        },
      });
      return contractForms;
    } catch (error) {
      this.logger.error('❌ Lỗi khi lấy danh sách hợp đồng mẫu', error);
      throw new Error('Không thể lấy danh sách hợp đồng mẫu');
    }
  }

  async uploadContractForm(
    educationSystemId: string,
    file: Express.Multer.File,
  ) {
    try {
      const educationalSystem = await this.educationalSystemRepository.findOne({
        where: { id: educationSystemId },
      });
      if (!educationalSystem) {
        throw new NotFoundException('Hệ đào tạo không tồn tại');
      }
      const fileUploadResponse = await this.uploadFile(file);
      educationalSystem.contractForm = fileUploadResponse;
      await this.educationalSystemRepository.save(educationalSystem);
      return educationalSystem;
    } catch (error) {
      this.logger.error('❌ Lỗi khi tải lên hợp đồng mẫu', error);
      throw new BadRequestException('Không thể tải lên hợp đồng mẫu');
    }
  }

  private async uploadFile(
    file: Express.Multer.File,
  ): Promise<FileUploadResponseDto> {
    const mimeType = file.mimetype;
    const buffer = file.buffer;
    const originalName = file.originalname;
    const fileName = this.generateFileName(originalName);
    const url = await this.uploadToMinio(
      buffer,
      fileName,
      mimeType,
      originalName,
    );
    return {
      originalName,
      fileName,
      url,
      size: buffer.length,
      mimeType,
      fileType: 'document',
      uploadedAt: new Date(),
    };
  }

  private generateFileName(originalName: string): string {
    const sanitizedName = this.sanitizeFilename(originalName);
    const timestamp = new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[-:]/g, '')
      .replace('T', '-');
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const extension = originalName.split('.').pop();
    const filename = `${sanitizedName}-${timestamp}-${randomSuffix}.${extension}`;
    return filename;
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

  private sanitizeFilename(name: string): string {
    try {
      return name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    } catch (error) {
      console.error('Error sanitizing filename:', error);
      return '';
    }
  }
}
