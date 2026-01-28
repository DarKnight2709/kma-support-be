import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { QueryFailedError, Repository } from 'typeorm';
import { CreateProjectLecturerHoursDto, UpdateProjectLecturerHoursDto } from './project-lecturer-hours.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class ProjectLecturerHoursService {
  private readonly logger = new Logger(ProjectLecturerHoursService.name);

  constructor(
    @InjectRepository(ProjectLecturerHoursEntity)
    private readonly projectLecturerHoursRepository: Repository<ProjectLecturerHoursEntity>,
  ) {}

  async findAll() {
    try {
      return await this.projectLecturerHoursRepository.find({
        relations: {
          educationalSystem: true,
        },
      });
    } catch (error) {
      this.logger.error('Lỗi lấy tất cả cấu hình giờ giảng viên', error);
      throw new BadRequestException({
        message: 'Không thể lấy tất cả cấu hình giờ giảng viên',
      });
    }
  }

  async create(createDto: CreateProjectLecturerHoursDto) {
    const existing = await this.projectLecturerHoursRepository.findOne({
      where: { educationalSystemId: createDto.educationalSystemId },
    });

    if (existing) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        message: 'Cấu hình giờ giảng viên cho hệ đào tạo này đã tồn tại',
      });
    }
    try {
      const projectLecturerHours = this.projectLecturerHoursRepository.create(createDto);

      return await this.projectLecturerHoursRepository.save(projectLecturerHours);
    } catch (error) {
      this.logger.error('Lỗi tạo cấu hình giờ giảng viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Cấu hình giờ giảng viên đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể tạo cấu hình giờ giảng viên',
      });
    }
  }

  async findOne(id: string) {
    const projectLecturerHours = await this.projectLecturerHoursRepository.findOne({
      where: { id },
      relations: {
        educationalSystem: true,
      },
    });

    if (!projectLecturerHours) {
      throw new NotFoundException({
        message: 'Không tìm thấy cấu hình giờ giảng viên',
      });
    }

    return projectLecturerHours;
  }

  async update(id: string, updateDto: UpdateProjectLecturerHoursDto) {
    const projectLecturerHours = await this.findOne(id);

    if (updateDto.educationalSystemId && updateDto.educationalSystemId !== projectLecturerHours.educationalSystemId) {
      const existing = await this.projectLecturerHoursRepository.findOne({
        where: { educationalSystemId: updateDto.educationalSystemId },
      });

      if (existing) {
        throw new ConflictException({
          message: 'Cấu hình giờ giảng viên cho hệ đào tạo này đã tồn tại',
        });
      }
    }

    try {
      const updatedProjectLecturerHours = merge(projectLecturerHours, updateDto, [
        'educationalSystemId',
        'firstLecturerHours',
        'secondLecturerHours',
      ]);

      return await this.projectLecturerHoursRepository.save(updatedProjectLecturerHours);
    } catch (error) {
      this.logger.error('Lỗi cập nhật cấu hình giờ giảng viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          message: 'Cấu hình giờ giảng viên đã tồn tại',
        });
      }
      throw new BadRequestException({
        message: 'Không thể cập nhật cấu hình giờ giảng viên',
      });
    }
  }

  async remove(id: string) {
    const projectLecturerHours = await this.findOne(id);
    try {
      await this.projectLecturerHoursRepository.remove(projectLecturerHours);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa cấu hình giờ giảng viên', error);
      throw new BadRequestException({
        message: 'Không thể xóa cấu hình giờ giảng viên',
      });
    }
  }
}
