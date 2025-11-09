import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { VisitingLecturerController } from './visiting-lecturer.controller';
import { VisitingLecturerService } from './visiting-lecturer.service';
import { ExportVisitingLecturerAppendixService } from './export/export-visiting-lecturer-appendix.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VisitingLecturerEntity,
      FacultyDepartmentEntity,
      SubjectEntity,
      AcademicCredentialsEntity,
    ]),
  ],
  controllers: [VisitingLecturerController],
  providers: [VisitingLecturerService, ExportVisitingLecturerAppendixService],
  exports: [VisitingLecturerService],
})
export class VisitingLecturerModule {}
