import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { Repository } from 'typeorm';
import { ProjectLecturerHoursDto } from './project-lecturer-hours.dto';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';

@Injectable()
export class ProjectLecturerHoursService {
  constructor(
    @InjectRepository(ProjectLecturerHoursEntity)
    private readonly projectLecturerHoursRepository: Repository<ProjectLecturerHoursEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
  ) {}

  async findAll() {
    return await this.projectLecturerHoursRepository.find({
      relations: {
        educationalSystem: true,
      },
    });
  }

  async create(createDto: ProjectLecturerHoursDto) {
    const projectLecturerHours = this.projectLecturerHoursRepository.create(createDto);
    return await this.projectLecturerHoursRepository.save(projectLecturerHours);
  }

  async findOne(id: string) {
    const projectLecturerHours = await this.projectLecturerHoursRepository.findOne({
      where: { id },
      relations: {
        educationalSystem: true,
      },
    });

    if (!projectLecturerHours) {
      throw new NotFoundException('Không tìm thấy cấu hình giờ giảng viên');
    }

    return projectLecturerHours;
  }

  async update(id: string, updateDto: ProjectLecturerHoursDto) {
    const projectLecturerHours = await this.projectLecturerHoursRepository.preload({
      id,
      firstLecturerHours: updateDto.firstLecturerHours,
      secondLecturerHours: updateDto.secondLecturerHours,
    });

    if (!projectLecturerHours) {
      throw new NotFoundException('Không tìm thấy cấu hình giờ giảng viên');
    }

    if (updateDto.educationalSystemId && updateDto.educationalSystemId !== projectLecturerHours.educationalSystemId) {
      const existingEducationalSystem = await this.educationalSystemRepository.existsBy({
        id: updateDto.educationalSystemId,
      });

      if (!existingEducationalSystem) {
        throw new NotFoundException('Không tìm thấy hệ đào tạo');
      }

      projectLecturerHours.educationalSystemId = updateDto.educationalSystemId;
    }

    return await this.projectLecturerHoursRepository.save(projectLecturerHours);
  }

  async remove(id: string) {
    const result = await this.projectLecturerHoursRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy cấu hình giờ giảng viên');
    }

    return { id };
  }
}
