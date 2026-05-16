import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { paginate } from 'src/shared/utils/paginate';
import { In, QueryFailedError, Repository } from 'typeorm';
import {
  LectureInvitationMoneyDto,
  QueryLectureInvitationMoneyDto,
  UpdateLectureInvitationMoneyDto,
} from './lecture-invitation-money.dto';

@Injectable()
export class LectureInvitationMoneyService {
  constructor(
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
  ) {}

  async create(dto: LectureInvitationMoneyDto) {
    await this.validateRelations([dto]);

    try {
      const entity = this.lectureInvitationMoneyRepository.create(this.toEntityPayload(dto));
      const savedEntity = await this.lectureInvitationMoneyRepository.save(entity);
      return this.findOneOrFail(savedEntity.id);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QueryLectureInvitationMoneyDto) {
    const { academicCredentialId, educationalSystemId, professionalRankId } = queryDto;
    return paginate(this.lectureInvitationMoneyRepository, queryDto, {
      where: {
        academicCredentialId: academicCredentialId || undefined,
        educationalSystemId: educationalSystemId || undefined,
        professionalRankId: professionalRankId || undefined,
      },
      relations: { academicCredential: true, educationalSystem: true, professionalRank: true },
      select: {
        id: true,
        money: true,
        salaryCoefficientAbove: true,
        educationalSystemId: true,
        academicCredentialId: true,
        professionalRankId: true,
        educationalSystem: { id: true, educationLevels: true, tuitions: true, studentCategory: true },
        academicCredential: { id: true, name: true },
        professionalRank: { id: true, name: true },
      },
      order: {
        educationalSystem: { educationLevels: 'ASC', tuitions: 'ASC', studentCategory: 'DESC' },
        academicCredential: { name: 'ASC' },
        professionalRank: { name: 'ASC' },
        money: 'DESC',
      },
    });
  }

  async update(body: UpdateLectureInvitationMoneyDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách tiền mời giảng không được trùng ID');
    this.validateUniqueValues(
      body.data.map(
        (item) =>
          `${item.academicCredentialId ?? ''}:${item.educationalSystemId ?? ''}:${item.professionalRankId ?? ''}:${
            item.salaryCoefficientAbove ?? 0
          }:${item.money}`,
      ),
      'Danh sách tiền mời giảng không được chứa cấu hình trùng lặp',
    );
    await this.validateRelations(body.data);

    const entities = await this.lectureInvitationMoneyRepository.find({
      where: { id: In(ids) },
      select: {
        id: true,
        money: true,
        salaryCoefficientAbove: true,
        educationalSystemId: true,
        academicCredentialId: true,
        professionalRankId: true,
      },
    });

    if (entities.length !== ids.length) {
      const foundIds = new Set(entities.map((entity) => entity.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều tiền mời giảng không tồn tại: ${missingIds.join(', ')}`);
    }

    const entityMap = new Map(entities.map((entity) => [entity.id, entity]));
    const updatedEntities = body.data.map((item) =>
      this.lectureInvitationMoneyRepository.merge(entityMap.get(item.id)!, this.toEntityPayload(item)),
    );

    try {
      await this.lectureInvitationMoneyRepository.manager.transaction(async (manager) => {
        await manager.save(LectureInvitationMoneyEntity, updatedEntities);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.lectureInvitationMoneyRepository.find({
      where: { id: In(ids) },
      relations: { academicCredential: true, educationalSystem: true, professionalRank: true },
      select: {
        id: true,
        money: true,
        salaryCoefficientAbove: true,
        educationalSystemId: true,
        academicCredentialId: true,
        professionalRankId: true,
        educationalSystem: { id: true, educationLevels: true, tuitions: true, studentCategory: true },
        academicCredential: { id: true, name: true },
        professionalRank: { id: true, name: true },
      },
      order: { money: 'DESC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingEntities = await this.lectureInvitationMoneyRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingEntities.length !== ids.length) {
      const existingIds = new Set(existingEntities.map((entity) => entity.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều tiền mời giảng không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.lectureInvitationMoneyRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy tiền mời giảng');
    }

    return ids;
  }

  private async findOneOrFail(id: string) {
    const entity = await this.lectureInvitationMoneyRepository.findOne({
      where: { id },
      relations: { academicCredential: true, educationalSystem: true, professionalRank: true },
      select: {
        id: true,
        money: true,
        salaryCoefficientAbove: true,
        educationalSystemId: true,
        academicCredentialId: true,
        professionalRankId: true,
        educationalSystem: { id: true, educationLevels: true, tuitions: true, studentCategory: true },
        academicCredential: { id: true, name: true },
        professionalRank: { id: true, name: true },
      },
    });

    if (!entity) {
      throw new NotFoundException('Không tìm thấy tiền mời giảng');
    }

    return entity;
  }

  private toEntityPayload(dto: LectureInvitationMoneyDto) {
    return {
      money: dto.money,
      salaryCoefficientAbove: dto.salaryCoefficientAbove ?? 0,
      educationalSystemId: dto.educationalSystemId ?? null,
      academicCredentialId: dto.academicCredentialId ?? null,
      professionalRankId: dto.professionalRankId ?? null,
    };
  }

  private async validateRelations(items: LectureInvitationMoneyDto[]) {
    const educationalSystemIds = [
      ...new Set(items.map((item) => item.educationalSystemId).filter(Boolean)),
    ] as string[];
    const academicCredentialIds = [
      ...new Set(items.map((item) => item.academicCredentialId).filter(Boolean)),
    ] as string[];
    const professionalRankIds = [...new Set(items.map((item) => item.professionalRankId).filter(Boolean))] as string[];

    await Promise.all([
      this.assertExistingIds(this.educationalSystemRepository, educationalSystemIds, 'Không tìm thấy hệ đào tạo'),
      this.assertExistingIds(this.academicCredentialRepository, academicCredentialIds, 'Không tìm thấy học hàm/học vị'),
      this.assertExistingIds(
        this.professionalRankRepository,
        professionalRankIds,
        'Không tìm thấy hạng chức danh nghề nghiệp',
      ),
    ]);
  }

  private async assertExistingIds<T extends { id: string }>(repository: Repository<T>, ids: string[], message: string) {
    if (!ids.length) return;

    const rows = await repository.find({ where: { id: In(ids) } as any, select: { id: true } as any });
    if (rows.length !== ids.length) {
      const foundIds = new Set(rows.map((row) => row.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`${message}: ${missingIds.join(', ')}`);
    }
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
        throw new ConflictException('Tiền mời giảng đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Dữ liệu liên kết không tồn tại hoặc tiền mời giảng đang được liên kết');
      }
    }

    throw error;
  }
}
