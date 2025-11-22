import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { ProjectController } from './project.controller';
import { ProjectService } from './project.service';
import { ProjectWordParserService } from './word-parser.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProjectEntity,
      AcademicYearEntity,
      FacultyDepartmentEntity,
      UserEntity,
      VisitingLecturerEntity,
    ]),
  ],
  controllers: [ProjectController],
  providers: [ProjectService, ProjectWordParserService],
  exports: [ProjectService],
})
export class ProjectModule {}
