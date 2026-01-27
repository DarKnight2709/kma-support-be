import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ConfigService } from 'src/shared/services/config.service';
import { generateFileName } from 'src/shared/utils/utils';
import { Repository } from 'typeorm';
import { MinioService } from '../../shared/services/minio.service';

@Injectable()
export class ContractFormService {
  private readonly logger = new Logger(ContractFormService.name);
  private readonly bucketName: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    private readonly minioService: MinioService,
  ) {
    this.bucketName = this.configService.get('MINIO_CONTRACT_FORM_BUCKET_NAME');
  }

  async getAllContractForm() {
    try {
      return await this.educationalSystemRepository.find({
        select: {
          id: true,
          educationLevels: true,
          tuitions: true,
          contractForm: true,
          studentCategory: true,
        },
        order: {
          educationLevels: 'ASC',
          tuitions: 'ASC',
          studentCategory: 'DESC',
        },
      });
    } catch (error) {
      this.logger.error('❌ Lỗi khi lấy danh sách hợp đồng mẫu', error);
      throw new Error('Không thể lấy danh sách hợp đồng mẫu');
    }
  }

  async uploadContractForm(educationSystemId: string, file: Express.Multer.File) {
    const educationalSystem = await this.educationalSystemRepository.findOne({
      where: { id: educationSystemId },
    });

    if (!educationalSystem) {
      throw new NotFoundException('Hệ đào tạo không tồn tại');
    }

    try {
      const mimeType = file.mimetype;
      const buffer = file.buffer;
      const originalName = file.originalname;
      const fileName = generateFileName(originalName);
      const url = await this.minioService.upload(buffer, fileName, mimeType, originalName, this.bucketName);

      educationalSystem.contractForm = {
        originalName,
        fileName,
        url,
        size: buffer.length,
        mimeType,
        fileType: 'document',
        uploadedAt: new Date(),
      };

      await this.educationalSystemRepository.save(educationalSystem);
      return educationalSystem;
    } catch (error) {
      this.logger.error('❌ Lỗi khi tải lên hợp đồng mẫu', error);
      throw new BadRequestException('Không thể tải lên hợp đồng mẫu');
    }
  }

  async replaceFileFromUrl(objectName: string, fileUrl: string): Promise<void> {
    await this.minioService.replaceByFileUrl(objectName, fileUrl, this.bucketName);
  }
}
