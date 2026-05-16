import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  AcademicCredentialDto,
  AcademicCredentialQueryDto,
  UpdateAcademicCredentialDto,
} from './academic-credential.dto';

@Injectable()
export class AcademicCredentialService {
  constructor(
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
  ) {}

  async create(createAcademicCredentialDto: AcademicCredentialDto) {
    try {
      const academicCredential = this.academicCredentialRepository.create({
        ...createAcademicCredentialDto,
        description: createAcademicCredentialDto.description ?? '',
      });
      return await this.academicCredentialRepository.save(academicCredential);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: AcademicCredentialQueryDto) {
    const { search } = queryDto;
    return paginate(this.academicCredentialRepository, queryDto, {
      where: search ? { name: ILike(`%${search}%`) } : undefined,
      select: { id: true, name: true, description: true },
      order: { name: 'ASC' },
    });
  }

  async update(body: UpdateAcademicCredentialDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách học hàm/học vị không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.name.toLowerCase()),
      'Tên học hàm/học vị trong danh sách cập nhật không được trùng lặp',
    );

    const academicCredentials = await this.academicCredentialRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, description: true },
    });

    if (academicCredentials.length !== ids.length) {
      const foundIds = new Set(academicCredentials.map((academicCredential) => academicCredential.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều học hàm/học vị không tồn tại: ${missingIds.join(', ')}`);
    }

    const academicCredentialMap = new Map(
      academicCredentials.map((academicCredential) => [academicCredential.id, academicCredential]),
    );
    const updatedAcademicCredentials = body.data.map((item) =>
      this.academicCredentialRepository.merge(academicCredentialMap.get(item.id)!, {
        name: item.name,
        description: item.description ?? '',
      }),
    );

    try {
      await this.academicCredentialRepository.manager.transaction(async (manager) => {
        await manager.save(AcademicCredentialsEntity, updatedAcademicCredentials);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.academicCredentialRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, description: true },
      order: { name: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingAcademicCredentials = await this.academicCredentialRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingAcademicCredentials.length !== ids.length) {
      const existingIds = new Set(existingAcademicCredentials.map((academicCredential) => academicCredential.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều học hàm/học vị không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.academicCredentialRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy học hàm/học vị');
    }

    return ids;
  }

  private validateUniqueValues(values: string[], message: string) {
    if (new Set(values).size !== values.length) {
      throw new BadRequestException(message);
    }
  }

  private handlePersistenceError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string };
      if (driverError?.code === '23505') {
        throw new ConflictException('Học hàm/học vị đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Học hàm/học vị đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
