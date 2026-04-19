import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ILike, Repository } from 'typeorm';
import { AcademicCredentialDto, AcademicCredentialQueryDto } from './academic-credential.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class AcademicCredentialService {
  constructor(
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
  ) {}

  async create(createAcademicCredentialDto: AcademicCredentialDto) {
    const academicCredential = this.academicCredentialRepository.create(createAcademicCredentialDto);
    return await this.academicCredentialRepository.save(academicCredential);
  }

  async findAll(queryDto: AcademicCredentialQueryDto) {
    return paginate(this.academicCredentialRepository, queryDto, {
      where: {
        name: queryDto?.search ? ILike(`%${queryDto.search}%`) : undefined,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async update(id: string, updateDto: AcademicCredentialDto) {
    // preload: tìm entity theo id, merge data mới vào, trả về entity đã merge
    // trả về undefined nếu không tìm thấy
    const academicCredential = await this.academicCredentialRepository.preload({
      id,
      name: updateDto.name,
      description: updateDto.description ?? '',
    });

    if (!academicCredential) {
      throw new NotFoundException('Không tìm thấy học hàm/học vị');
    }

    return await this.academicCredentialRepository.save(academicCredential);
  }

  async hardRemove(id: string) {
    const result = await this.academicCredentialRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy học hàm/học vị');
    }

    return { id };
  }
}
