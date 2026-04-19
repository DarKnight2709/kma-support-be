import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectLecturerHoursController } from './project-lecturer-hours.controller';
import { ProjectLecturerHoursService } from './project-lecturer-hours.service';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ProjectLecturerHoursEntity, EducationalSystemEntity])],
  controllers: [ProjectLecturerHoursController],
  providers: [ProjectLecturerHoursService],
  exports: [ProjectLecturerHoursService],
})
export class ProjectLecturerHoursModule {}
