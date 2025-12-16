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
import {
  CreateProjectLecturerHoursDto,
  UpdateProjectLecturerHoursDto,
} from './project-lecturer-hours.dto';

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
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy tất cả cấu hình giờ giảng viên',
      });
    }
  }

  async create(createDto: CreateProjectLecturerHoursDto) {
    try {
      // Check if a record already exists for this educational system
      const existing = await this.projectLecturerHoursRepository.findOne({
        where: { educationalSystemId: createDto.educationalSystemId },
      });

      if (existing) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Cấu hình giờ giảng viên cho hệ đào tạo này đã tồn tại',
        });
      }

      const projectLecturerHours =
        this.projectLecturerHoursRepository.create(createDto);

      const newProjectLecturerHours =
        await this.projectLecturerHoursRepository.save(projectLecturerHours);

      return newProjectLecturerHours;
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      this.logger.error('Lỗi tạo cấu hình giờ giảng viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Cấu hình giờ giảng viên đã tồn tại',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể tạo cấu hình giờ giảng viên',
      });
    }
  }

  async findOne(id: string, includeDeleted = false) {
    try {
      const projectLecturerHours =
        await this.projectLecturerHoursRepository.findOne({
          where: { id },
          withDeleted: includeDeleted,
          relations: ['educationalSystem'],
        });

      if (!projectLecturerHours) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy cấu hình giờ giảng viên',
        });
      }

      return projectLecturerHours;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi lấy thông tin cấu hình giờ giảng viên', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể lấy thông tin cấu hình giờ giảng viên',
      });
    }
  }

  async update(id: string, updateDto: UpdateProjectLecturerHoursDto) {
    try {
      const projectLecturerHours = await this.findOne(id);

      // Check if updating to a different educational system that already has config
      if (
        updateDto.educationalSystemId &&
        updateDto.educationalSystemId !==
          projectLecturerHours.educationalSystemId
      ) {
        const existing = await this.projectLecturerHoursRepository.findOne({
          where: { educationalSystemId: updateDto.educationalSystemId },
        });

        if (existing) {
          throw new ConflictException({
            statusCode: HttpStatus.CONFLICT,
            message: 'Cấu hình giờ giảng viên cho hệ đào tạo này đã tồn tại',
          });
        }
      }

      Object.assign(projectLecturerHours, updateDto);

      const updatedProjectLecturerHours =
        await this.projectLecturerHoursRepository.save(projectLecturerHours);

      return updatedProjectLecturerHours;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      ) {
        throw error;
      }
      this.logger.error('Lỗi cập nhật cấu hình giờ giảng viên', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Cấu hình giờ giảng viên đã tồn tại',
        });
      }
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể cập nhật cấu hình giờ giảng viên',
      });
    }
  }

  async remove(id: string) {
    try {
      const projectLecturerHours = await this.findOne(id, true);

      await this.projectLecturerHoursRepository.remove(projectLecturerHours);

      return { id };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Lỗi xóa cấu hình giờ giảng viên', error);
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Không thể xóa cấu hình giờ giảng viên',
      });
    }
  }
}
