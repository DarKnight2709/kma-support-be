import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import {
  CreateLectureInvitationMoneyDto,
  QueryLectureInvitationMoneyDto,
  UpdateLectureInvitationMoneyDto,
} from './lecture-invitation-money.dto';
import merge from '../../shared/utils/merge';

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

  async create(createLectureInvitationMoneyDto: CreateLectureInvitationMoneyDto) {
    const exist = await this.lectureInvitationMoneyRepository.exists({
      where: {
        educationalSystemId: createLectureInvitationMoneyDto.educationalSystemId,
        academicCredentialId: createLectureInvitationMoneyDto.academicCredentialId,
        professionalRankId: createLectureInvitationMoneyDto.professionalRankId,
        salaryCoefficientAbove: createLectureInvitationMoneyDto.salaryCoefficientAbove,
      },
    });

    if (exist) {
      throw new ConflictException({
        message: 'Tiền mời giảng đã tồn tại',
      });
    }

    let educationalSystem: EducationalSystemEntity | null = null;
    if (createLectureInvitationMoneyDto.educationalSystemId) {
      educationalSystem = await this.educationalSystemRepository.findOne({
        where: { id: createLectureInvitationMoneyDto.educationalSystemId },
      });

      if (!educationalSystem) {
        throw new NotFoundException({
          message: 'Không tìm thấy hệ đào tạo',
        });
      }
    }

    let academicCredential: AcademicCredentialsEntity | null = null;
    if (createLectureInvitationMoneyDto.academicCredentialId) {
      academicCredential = await this.academicCredentialRepository.findOne({
        where: { id: createLectureInvitationMoneyDto.academicCredentialId },
      });

      if (!academicCredential) {
        throw new NotFoundException({
          message: 'Không tìm thấy học hàm/học vị',
        });
      }
    }

    let professionalRank: ProfessionalRankEntity | null = null;
    if (createLectureInvitationMoneyDto.professionalRankId) {
      professionalRank = await this.professionalRankRepository.findOne({
        where: { id: createLectureInvitationMoneyDto.professionalRankId },
      });
      if (!professionalRank) {
        throw new NotFoundException({
          message: 'Không tìm thấy hạng chứ danh nghề nghiệp',
        });
      }
    }
    try {
      const lectureInvitationMoney = this.lectureInvitationMoneyRepository.create({
        ...createLectureInvitationMoneyDto,
        academicCredential: academicCredential || undefined,
        educationalSystem: educationalSystem || undefined,
        professionalRank: professionalRank || undefined,
      });

      return await this.lectureInvitationMoneyRepository.save(lectureInvitationMoney);
    } catch (error) {
      this.logger.error('Lỗi tạo tiền mời giảng', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Tiền mời giảng đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể tạo tiền mời giảng',
      });
    }
  }

  async findAll(queryDto: QueryLectureInvitationMoneyDto) {
    try {
      const { page, limit, academicCredentialId, educationalSystemId, professionalRankId } = queryDto;
      const skip = (page - 1) * limit;

      const whereCondition: any = {
        academicCredentialId: academicCredentialId || undefined,
      };

      if (educationalSystemId) {
        whereCondition.educationalSystemId = educationalSystemId;
      }

      if (professionalRankId) {
        whereCondition.professionalRankId = professionalRankId;
      }

      Object.keys(whereCondition).forEach((key) => {
        if (whereCondition[key] === undefined) {
          delete whereCondition[key];
        }
      });

      const [data, total] = await this.lectureInvitationMoneyRepository.findAndCount({
        where: whereCondition,
        skip,
        take: limit,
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
      this.logger.error('Lỗi lấy danh sách tiền mời giảng', error);
      throw new BadRequestException({
        message: 'Không thể lấy danh sách tiền mời giảng',
      });
    }
  }

  async update(id: string, updateLectureInvitationMoneyDto: UpdateLectureInvitationMoneyDto) {
    const lectureInvitationMoney = await this.lectureInvitationMoneyRepository.findOne({
      where: { id },
      select: { id: true, academicCredentialId: true },
    });

    if (!lectureInvitationMoney) {
      throw new NotFoundException({
        message: 'Không tìm thấy tiền mời giảng',
      });
    }

    const exist = await this.lectureInvitationMoneyRepository.exists({
      where: {
        educationalSystemId: updateLectureInvitationMoneyDto.educationalSystemId,
        academicCredentialId: updateLectureInvitationMoneyDto.academicCredentialId,
        professionalRankId: updateLectureInvitationMoneyDto.professionalRankId,
        salaryCoefficientAbove: updateLectureInvitationMoneyDto.salaryCoefficientAbove,
      },
    });

    if (exist) {
      throw new ConflictException({
        message: 'Tiền mời giảng đã tồn tại',
      });
    }

    if (
      updateLectureInvitationMoneyDto.educationalSystemId &&
      updateLectureInvitationMoneyDto.educationalSystemId !== lectureInvitationMoney.educationalSystemId
    ) {
      const educationalSystem = await this.educationalSystemRepository.findOne({
        where: { id: updateLectureInvitationMoneyDto.educationalSystemId },
      });

      if (!educationalSystem) {
        throw new NotFoundException({
          message: 'Không tìm thấy hệ đào tạo',
        });
      }
    }

    if (
      updateLectureInvitationMoneyDto.academicCredentialId &&
      updateLectureInvitationMoneyDto.academicCredentialId !== lectureInvitationMoney.academicCredentialId
    ) {
      const academicCredential = await this.academicCredentialRepository.findOne({
        where: { id: updateLectureInvitationMoneyDto.academicCredentialId },
      });

      if (!academicCredential) {
        throw new NotFoundException({
          message: 'Không tìm thấy học hàm/học vị',
        });
      }
    }

    if (
      updateLectureInvitationMoneyDto.professionalRankId &&
      updateLectureInvitationMoneyDto.professionalRankId !== lectureInvitationMoney.professionalRankId
    ) {
      const professionalRank = await this.professionalRankRepository.findOne({
        where: { id: updateLectureInvitationMoneyDto.professionalRankId },
      });

      if (!professionalRank) {
        throw new NotFoundException({
          message: 'Không tìm thấy hạng chứ danh nghề nghiệp',
        });
      }
    }

    try {
      const updatedLectureInvitationMoney = merge(
        lectureInvitationMoney,
        updateLectureInvitationMoneyDto,
        ['money', 'salaryCoefficientAbove', 'educationalSystemId', 'academicCredentialId', 'professionalRankId'],
        {
          defaults: {
            professionalRankId: null,
            salaryCoefficientAbove: 0,
          },
        },
      );

      return await this.lectureInvitationMoneyRepository.save(updatedLectureInvitationMoney);
    } catch (error) {
      this.logger.error('Lỗi cập nhật tiền mời giảng', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Tiền mời giảng đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể cập nhật tiền mời giảng',
      });
    }
  }

  async hardRemove(id: string) {
    const lectureInvitationMoney = await this.lectureInvitationMoneyRepository.findOne({
      where: {
        id,
      },
      relations: {
        academicCredential: true,
        educationalSystem: true,
        professionalRank: true,
      },
    });

    if (!lectureInvitationMoney) {
      throw new NotFoundException({
        message: 'Không tìm thấy tiền mời giảng',
      });
    }
    try {
      await this.lectureInvitationMoneyRepository.remove(lectureInvitationMoney);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa vĩnh viễn tiền mời giảng', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể xóa vĩnh viễn tiền mời giảng',
      });
    }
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
