import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { FindOptionsWhere, IsNull, Not, Repository } from 'typeorm';
import { LectureInvitationMoneyDto, QueryLectureInvitationMoneyDto } from './lecture-invitation-money.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class LectureInvitationMoneyService {
  private readonly logger = new Logger(LectureInvitationMoneyService.name);

  constructor(
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
    @InjectRepository(AcademicCredentialsEntity)
    private readonly academicCredentialRepository: Repository<AcademicCredentialsEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(ProfessionalRankEntity)
    private readonly professionalRankRepository: Repository<ProfessionalRankEntity>,
  ) {
    // this.init();
  }

  async create(dto: LectureInvitationMoneyDto) {
    // Validate tất cả FK song song, bỏ check exists trước
    // Unique constraint trong DB sẽ throw QueryFailedError → GlobalExceptionFilter xử lý
    await Promise.all([
      this.assertExists(this.educationalSystemRepository, dto.educationalSystemId, 'Không tìm thấy hệ đào tạo'),
      this.assertExists(this.academicCredentialRepository, dto.academicCredentialId, 'Không tìm thấy học hàm/học vị'),
      this.assertExists(
        this.professionalRankRepository,
        dto.professionalRankId,
        'Không tìm thấy hạng chức danh nghề nghiệp',
      ),
    ]);

    // TypeORM nhận FK id trực tiếp, không cần fetch entity rồi gán relation
    const entity = this.lectureInvitationMoneyRepository.create(dto);
    return this.lectureInvitationMoneyRepository.save(entity);
  }

  async findAll(queryDto: QueryLectureInvitationMoneyDto) {
    const { academicCredentialId, educationalSystemId, professionalRankId } = queryDto;

    const whereCondition: FindOptionsWhere<LectureInvitationMoneyEntity> = {
      academicCredentialId,
      educationalSystemId,
      professionalRankId,
    };

    return paginate(this.lectureInvitationMoneyRepository, queryDto, {
      where: whereCondition,
      order: {
        educationalSystem: {
          educationLevels: 'ASC',
          tuitions: 'ASC',
          studentCategory: 'DESC',
        },
        academicCredential: {
          name: 'ASC',
        },
        professionalRank: {
          name: 'ASC',
        },
        money: 'DESC',
      },
      relations: {
        academicCredential: true,
        educationalSystem: true,
        professionalRank: true,
      },
      select: {
        id: true,
        money: true,
        salaryCoefficientAbove: true,
        educationalSystem: {
          id: true,
          educationLevels: true,
          tuitions: true,
          studentCategory: true,
        },
        academicCredential: {
          id: true,
          name: true,
        },
        educationalSystemId: true,
        academicCredentialId: true,
        professionalRankId: true,
        professionalRank: {
          id: true,
          name: true,
        },
      },
    });
  }

  async update(id: string, dto: LectureInvitationMoneyDto) {
    // ── 1. Fetch entity hiện tại ──────────────────────────────────────────
    const current = await this.lectureInvitationMoneyRepository.findOne({
      where: { id },
      select: {
        id: true,
        educationalSystemId: true,
        academicCredentialId: true,
        professionalRankId: true,
      },
    });

    if (!current) throw new NotFoundException('Không tìm thấy tiền mời giảng');

    // ── 2. Validate FK song song, chỉ khi thực sự thay đổi ───────────────
    await Promise.all([
      this.assertExists(
        this.educationalSystemRepository,
        dto.educationalSystemId !== current.educationalSystemId ? dto.educationalSystemId : undefined,
        'Không tìm thấy hệ đào tạo',
      ),
      this.assertExists(
        this.academicCredentialRepository,
        dto.academicCredentialId !== current.academicCredentialId ? dto.academicCredentialId : undefined,
        'Không tìm thấy học hàm/học vị',
      ),
      this.assertExists(
        this.professionalRankRepository,
        dto.professionalRankId !== current.professionalRankId ? dto.professionalRankId : undefined,
        'Không tìm thấy hạng chức danh nghề nghiệp',
      ),
    ]);

    // ── 3. merge + save ─────────────────────────────────────────────────
    const updated = this.lectureInvitationMoneyRepository.merge(current, {
      money: dto.money,
      salaryCoefficientAbove: dto.salaryCoefficientAbove ?? 0,
      educationalSystemId: dto.educationalSystemId,
      academicCredentialId: dto.academicCredentialId,
      professionalRankId: dto.professionalRankId ?? null,
    });

    return this.lectureInvitationMoneyRepository.save(updated);
  }

  async hardRemove(id: string) {
    const result = await this.lectureInvitationMoneyRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy tiền mời giảng');
    }

    return { id };
  }

  /**
   * Chỉ query khi id có giá trị.
   * existsBy nhẹ hơn findOne vì không fetch data, chỉ SELECT 1
   */
  private async assertExists(
    repository: Repository<any>,
    id: string | null | undefined,
    errorMessage: string,
  ): Promise<void> {
    if (!id) return;

    const exists = await repository.existsBy({ id });
    if (!exists) throw new NotFoundException(errorMessage);
  }

  private async init() {
    try {
      const educationalSystems = await this.educationalSystemRepository.find({
        where: {
          code: Not(IsNull()),
        },
      });
      const academicCredentials = await this.academicCredentialRepository.find();

      const lectureInvitationMoneys: LectureInvitationMoneyEntity[] = [];

      for (const educationalSystem of educationalSystems) {
        for (const academicCredential of academicCredentials) {
          const lectureInvitationMoney = await this.lectureInvitationMoneyRepository.findOne({
            where: {
              educationalSystemId: educationalSystem.id,
              academicCredentialId: academicCredential.id,
            },
          });

          if (!lectureInvitationMoney) {
            const newLectureInvitationMoney = this.lectureInvitationMoneyRepository.create({
              educationalSystemId: educationalSystem.id,
              academicCredentialId: academicCredential.id,
              money: 100000,
              salaryCoefficientAbove: 0,
            });

            lectureInvitationMoneys.push(newLectureInvitationMoney);
          }
        }
      }
      await this.lectureInvitationMoneyRepository.save(lectureInvitationMoneys);
    } catch (error) {
      this.logger.error('Lỗi khởi tạo tiền mời giảng', error);
      throw new BadRequestException({
        message: 'Không thể khởi tạo tiền mời giảng',
      });
    }
  }
}
