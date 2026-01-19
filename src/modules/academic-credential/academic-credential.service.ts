import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateAcademicCredentialDto,
  QueryAcademicCredentialDto,
  UpdateAcademicCredentialDto,
} from './academic-credential.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class AcademicCredentialService {
  private readonly logger = new Logger(AcademicCredentialService.name);

  constructor(
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async create(createAcademicCredentialDto: CreateAcademicCredentialDto) {
    try {
      const academicCredential = this.academicCredentialRepository.create(
        createAcademicCredentialDto,
      );

      return await this.academicCredentialRepository.save(academicCredential);
    } catch (error) {
      this.logger.error('Lỗi tạo học hàm/học vị', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Học hàm/học vị đã tồn tại');
      }
      throw new BadRequestException('Không thể tạo học hàm/học vị');
    }
  }

  async findAll(queryDto: QueryAcademicCredentialDto) {
    try {
      const { page, limit, search } = queryDto;
      const skip = (page - 1) * limit;

      const [data, total] =
        await this.academicCredentialRepository.findAndCount({
          where: {
            name: search ? ILike(`%${search}%`) : undefined,
          },
          skip,
          take: limit,
          order: {
            createdAt: 'DESC',
          },
        });

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách học hàm/học vị', error);
      throw new BadRequestException('Không thể lấy danh sách học hàm/học vị');
    }
  }

  async update(
    id: string,
    updateAcademicCredentialDto: UpdateAcademicCredentialDto,
  ) {
    const academicCredential = await this.academicCredentialRepository.findOne({
      where: {
        id,
      },
    });

    if (!academicCredential) {
      throw new NotFoundException('Không tìm thấy học hàm/học vị');
    }

    try {
      const updatedAcademicCredential = merge(
        academicCredential,
        updateAcademicCredentialDto,
        ['name', 'description'],
        {
          defaults: {
            name: '',
            description: '',
          },
        },
      );

      return await this.academicCredentialRepository.save(
        updatedAcademicCredential,
      );
    } catch (error) {
      this.logger.error('Lỗi cập nhật học hàm/học vị', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Tên học hàm/học vị đã tồn tại');
      }
      throw new BadRequestException('Không thể cập nhật học hàm/học vị');
    }
  }

  async hardRemove(id: string) {
    const academicCredential = await this.academicCredentialRepository.findOne({
      where: {
        id,
      },
    });

    if (!academicCredential) {
      throw new NotFoundException('Không tìm thấy học hàm/học vị');
    }

    try {
      await this.academicCredentialRepository.remove(academicCredential);
      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn học hàm/học vị', error);
      throw new BadRequestException(
        'Không thể xóa học hàm/học vị này, có thể nó đang được sử dụng',
      );
    }
  }
}
